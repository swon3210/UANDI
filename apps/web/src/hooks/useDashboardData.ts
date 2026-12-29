import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { type Dayjs } from 'dayjs';
import {
  buildCategoryColorMap,
  distinctColors,
  getCategoryColor,
  isSavingEntry,
  savingCategoryNames,
  sumEntryFlows,
  type EntryFlows,
} from '@uandi/cashbook-core';
import { useCashbookEntriesInRange } from '@/hooks/useCashbook';
import { useCashbookCategories } from '@/hooks/useCashbookCategories';
import { getPeriodRange, type PeriodKind } from '@/utils/date';
import { RECENT_ENTRIES_LIMIT } from '@/components/dashboard/RecentEntriesCard';
import type { CashbookEntry, CashbookCategory, CategoryGroup, CategorySubGroup } from '@/types';

/** 'all'(전체)은 지출·수입 총량 비교 전용 탭이다. */
export type GroupFilter = 'all' | CategoryGroup;

/** 지출·수입 그룹 안에서 고정/변동만 따로 보기 위한 세부 필터. */
export type SubGroupFilter = 'all' | 'fixed' | 'variable';

/** 고정/변동 세부 필터를 지원하는 그룹 (전체 탭은 고정/변동 구분이 없다) */
export function supportsSubGroup(group: GroupFilter): group is 'expense' | 'income' {
  return group === 'expense' || group === 'income';
}

// 고정 지출(fixed_expense)·정기 수입(regular_income)을 "고정"으로, 나머지를 "변동"으로 본다.
// 저축·투자(saving)는 고정도 변동도 아니다 — 지출 자체에서 뺀다(docs/pages/inner/cashbook-saving.md).
const FIXED_SUB_GROUPS: ReadonlySet<CategorySubGroup> = new Set([
  'fixed_expense',
  'regular_income',
]);

export type CategorySlice = {
  category: string;
  amount: number;
  color: string;
};

export type CategoryComparisonRow = {
  category: string;
  current: number;
  compare: number;
};

export type PeriodComparison = {
  /** 두 기간 중 어느 한쪽에라도 금액이 있는 카테고리. 현재 → 비교 금액 내림차순. */
  rows: CategoryComparisonRow[];
};

/** 상위 카테고리 기준 슬라이스. 하위가 있으면 children에 하위별 금액(상위 직접 기록분은 '상위(기타)')을 담는다. */
export type CategoryTreeSlice = CategorySlice & {
  children: CategorySlice[];
};

export type DashboardData = {
  byCategory: CategorySlice[];
  /** 도넛용: 하위 카테고리 금액을 상위로 합친 슬라이스 (금액 내림차순) */
  byParent: CategoryTreeSlice[];
  /** 전체 탭용: 수입·지출·모은 돈 기간 총량 (그룹 필터와 무관) */
  typeTotals: EntryFlows;
  /** 지출·수입의 세부 필터 '전체'용: 고정/변동 총량 (금액 0인 쪽은 제외) */
  byFixedVariable: CategorySlice[];
  total: number;
  hasEntries: boolean;
  /** 전체 탭 최근 내역 카드용 — 기간 안 내역 날짜 내림차순 최대 3건 */
  recentEntries: CashbookEntry[];
  comparison: PeriodComparison;
  isLoading: boolean;
  /** 비교 기간 데이터 로딩 중 (현재 기간과 별도로 비교 기간만 바꿀 수 있어 분리) */
  isCompareLoading: boolean;
};

/** 슬라이스 색을 한 차트 안에서 겹치지 않게 정리한다(같은 색은 같은 계열의 다른 명도로). */
function withDistinctColors<T extends { color: string }>(slices: T[]): T[] {
  const colors = distinctColors(slices.map((s) => s.color));
  return slices.map((s, i) => ({ ...s, color: colors[i] }));
}

function buildByCategory(
  entries: CashbookEntry[],
  colorMap: ReadonlyMap<string, string>
): CategorySlice[] {
  const sums = new Map<string, { group: CategoryGroup; amount: number }>();
  for (const entry of entries) {
    const prev = sums.get(entry.category);
    sums.set(entry.category, {
      group: prev?.group ?? entry.type,
      amount: (prev?.amount ?? 0) + entry.amount,
    });
  }

  const slices = [...sums.entries()]
    .map(([category, { group, amount }]) => ({
      category,
      amount,
      color: getCategoryColor(colorMap, group, category),
    }))
    .sort((a, b) => b.amount - a.amount);
  return withDistinctColors(slices);
}

/** 상위에 직접 기록된 금액을 하위 목록에서 구분해 보여줄 때의 라벨 */
export type DashboardLabels = {
  /** 상위에 직접 기록된 금액 라벨 (예: "식비(기타)") */
  directParent: (parent: string) => string;
  /** 고정/변동 묶음 라벨 (예: "고정 지출") */
  fixedVariable: (kind: 'fixed' | 'variable', group: 'expense' | 'income') => string;
};

/**
 * 하위 카테고리 금액을 상위 카테고리로 합친다. 카테고리 메타(타입+이름 → 상위 이름)로 판단하고,
 * 메타에 없거나 상위가 없는 카테고리는 그 자체가 상위다.
 */
function buildByParent(
  entries: CashbookEntry[],
  categories: CashbookCategory[] | undefined,
  colorMap: ReadonlyMap<string, string>,
  labels: DashboardLabels
): CategoryTreeSlice[] {
  const byId = new Map((categories ?? []).map((c) => [c.id, c]));
  const parentOf = new Map<string, string>();
  for (const c of categories ?? []) {
    const parent = c.parentCategoryId ? byId.get(c.parentCategoryId) : undefined;
    if (parent) parentOf.set(`${c.group}:${c.name}`, parent.name);
  }

  // 상위 → (하위 이름 → 금액). 상위 직접 기록분은 상위 이름 키로 담는다.
  const tree = new Map<string, Map<string, number>>();
  const groupOf = new Map<string, CategoryGroup>();
  for (const e of entries) {
    const parent = parentOf.get(`${e.type}:${e.category}`) ?? e.category;
    const children = tree.get(parent) ?? new Map<string, number>();
    children.set(e.category, (children.get(e.category) ?? 0) + e.amount);
    tree.set(parent, children);
    if (!groupOf.has(parent)) groupOf.set(parent, e.type);
  }

  const slices = [...tree.entries()].map(([parent, children]) => {
    const group = groupOf.get(parent) ?? 'expense';
    const amount = [...children.values()].reduce((sum, v) => sum + v, 0);
    // 하위 없이 상위만 기록됐으면 펼칠 것이 없다.
    const isLeaf = children.size === 1 && children.has(parent);
    const childSlices = isLeaf
      ? []
      : [...children.entries()]
          .map(([name, value]) => ({
            category: name === parent ? labels.directParent(parent) : name,
            amount: value,
            // 상위 직접 기록분은 상위 색, 하위는 하위 카테고리 색
            color: getCategoryColor(colorMap, group, name),
          }))
          .sort((a, b) => b.amount - a.amount);
    return {
      category: parent,
      amount,
      color: getCategoryColor(colorMap, group, parent),
      // 하위는 보통 상위 색을 물려받으므로 펼친 도넛에서는 같은 계열의 명도로 구분한다
      children: withDistinctColors(childSlices),
    };
  });

  return withDistinctColors(slices.sort((a, b) => b.amount - a.amount));
}

// 고정/변동은 카테고리가 아닌 묶음이라 카테고리 색과 겹치지 않는 고정 색을 쓴다.
const FIXED_VARIABLE_COLOR: [string, string] = ['#D8635A', '#3B82F6'];

function buildByFixedVariable(
  entries: CashbookEntry[],
  group: GroupFilter,
  lookup: SubGroupLookup,
  labels: DashboardLabels
): CategorySlice[] {
  if (!supportsSubGroup(group)) return [];
  let fixed = 0;
  let variable = 0;
  for (const e of filterEntries(entries, group, 'all', lookup)) {
    if (lookup.fixed.has(`${e.type}:${e.category}`)) fixed += e.amount;
    else variable += e.amount;
  }
  const fixedLabel = labels.fixedVariable('fixed', group);
  const variableLabel = labels.fixedVariable('variable', group);
  return [
    { category: fixedLabel, amount: fixed, color: FIXED_VARIABLE_COLOR[0] },
    { category: variableLabel, amount: variable, color: FIXED_VARIABLE_COLOR[1] },
  ].filter((s) => s.amount > 0);
}

function computeTotal(entries: CashbookEntry[]): number {
  return entries.reduce((sum, e) => sum + e.amount, 0);
}

/** 내역이 고정인지, 저축·투자인지 카테고리 이름으로 찾는 표 */
export type SubGroupLookup = {
  /** `타입:카테고리 이름`. 같은 이름이 여러 세부 그룹에 있으면 하나라도 고정이면 고정. */
  fixed: ReadonlySet<string>;
  /** 저축·투자 카테고리 이름 */
  saving: ReadonlySet<string>;
};

export function buildSubGroupLookup(categories: CashbookCategory[] | undefined): SubGroupLookup {
  const fixed = new Set<string>();
  for (const c of categories ?? []) {
    if (FIXED_SUB_GROUPS.has(c.subGroup)) fixed.add(`${c.group}:${c.name}`);
  }
  return { fixed, saving: savingCategoryNames(categories) };
}

/** 그룹·세부 필터에 드는 내역만 남긴다. 지출에서는 저축·투자를 뺀다. */
export function filterEntries(
  entries: CashbookEntry[],
  group: GroupFilter,
  subGroup: SubGroupFilter,
  lookup: SubGroupLookup
): CashbookEntry[] {
  if (group === 'all') return entries;
  const byGroup = entries.filter((e) => e.type === group && !isSavingEntry(e, lookup.saving));
  if (!supportsSubGroup(group) || subGroup === 'all') return byGroup;
  // 카테고리 메타에 없는(삭제·이름 변경된) 카테고리는 변동으로 취급한다.
  return byGroup.filter(
    (e) => lookup.fixed.has(`${e.type}:${e.category}`) === (subGroup === 'fixed')
  );
}

/** 카테고리별 비교 행 (현재·비교 기간 금액). */
function buildComparisonRows(
  current: CashbookEntry[],
  compare: CashbookEntry[]
): CategoryComparisonRow[] {
  const rows = new Map<string, CategoryComparisonRow>();
  const row = (category: string) => {
    let r = rows.get(category);
    if (!r) {
      r = { category, current: 0, compare: 0 };
      rows.set(category, r);
    }
    return r;
  };
  for (const e of current) row(e.category).current += e.amount;
  for (const e of compare) row(e.category).compare += e.amount;
  return [...rows.values()].sort((a, b) => b.current - a.current || b.compare - a.compare);
}

export function useDashboardData(args: {
  coupleId: string | null;
  period: PeriodKind;
  group: GroupFilter;
  subGroup: SubGroupFilter;
  cursor: Dayjs;
  /** 비교 기간 커서 (같은 period 단위) */
  compareCursor: Dayjs;
}): DashboardData {
  const { coupleId, period, group, subGroup, cursor, compareCursor } = args;
  const { start, end } = useMemo(() => getPeriodRange(period, cursor), [period, cursor]);
  const compareRange = useMemo(
    () => getPeriodRange(period, compareCursor),
    [period, compareCursor]
  );

  const entriesQuery = useCashbookEntriesInRange(coupleId, start, end);
  const compareQuery = useCashbookEntriesInRange(coupleId, compareRange.start, compareRange.end);
  const categoriesQuery = useCashbookCategories(coupleId);
  const t = useTranslations('dashboard');
  const labels = useMemo<DashboardLabels>(
    () => ({
      directParent: (parent) => t('donut.directParent', { parent }),
      fixedVariable: (kind, group) =>
        t(kind === 'fixed' ? 'donut.fixedLabel' : 'donut.variableLabel', {
          group: t(`group.${group}`),
        }),
    }),
    [t]
  );

  return useMemo(() => {
    const lookup = buildSubGroupLookup(categoriesQuery.data);
    const colorMap = buildCategoryColorMap(categoriesQuery.data);
    const filtered = filterEntries(entriesQuery.data ?? [], group, subGroup, lookup);
    const compareFiltered = filterEntries(compareQuery.data ?? [], group, subGroup, lookup);
    const total = computeTotal(filtered);

    return {
      byCategory: buildByCategory(filtered, colorMap),
      byParent: buildByParent(filtered, categoriesQuery.data, colorMap, labels),
      typeTotals: sumEntryFlows(entriesQuery.data ?? [], lookup.saving),
      byFixedVariable: buildByFixedVariable(entriesQuery.data ?? [], group, lookup, labels),
      total,
      hasEntries: filtered.length > 0,
      // 전체 탭 최근 내역 카드용. 그룹 필터와 무관하게 기간 안 내역을 날짜 내림차순으로.
      recentEntries: [...(entriesQuery.data ?? [])]
        .sort((a, b) => b.date.toMillis() - a.date.toMillis())
        .slice(0, RECENT_ENTRIES_LIMIT),
      comparison: {
        rows: buildComparisonRows(filtered, compareFiltered),
      },
      isLoading: entriesQuery.isLoading || categoriesQuery.isLoading,
      isCompareLoading: compareQuery.isLoading,
    };
  }, [
    entriesQuery.data,
    entriesQuery.isLoading,
    compareQuery.data,
    compareQuery.isLoading,
    categoriesQuery.data,
    categoriesQuery.isLoading,
    group,
    subGroup,
    labels,
  ]);
}
