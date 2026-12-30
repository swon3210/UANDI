import dayjs from 'dayjs';
import { z } from 'zod';
import {
  formatMoney,
  formatRecurrence,
  isSavingEntry,
  KO_RECURRENCE_LABELS,
  occurrenceDateInMonth,
  savingCategoryNames,
  sumEntryFlows,
  toMinorUnits,
  type CashbookEntryType,
  type CategoryGroup,
  type CategorySubGroup,
  type CurrencyCode,
  type RecurringSchedule,
} from '@uandi/cashbook-core';
import { RECURRENCE_SUBGROUPS } from '@/constants/default-categories';
import type { AssistantEntryList } from '@/lib/assistant/protocol';
import type { CashbookDestination } from '@/lib/cashbook-routes';
import type { Locale } from '@/lib/locale';
import { viewForecast, type Forecast } from '@/utils/forecast';

/**
 * 말랑이의 데이터 읽기 — 읽어 온 값을 모델에 줄 결과로 정리하는 순수 함수들
 * (docs/pages/inner/cashbook-assistant.md 「데이터로 답하기」).
 *
 * 읽기는 이 커플의 데이터만, 읽기 전용으로 한다(`assistant-data.ts`가 Firestore에서 읽는다).
 * 결과의 금액은 커플 통화로 서식을 입혀 넘긴다 — 모델이 최소 단위를 잘못 읽지 않게 한다.
 * 결과마다 답의 근거가 된 화면(`destination`)을 함께 정해, 답 아래 "자세히 보기" 카드로 붙인다.
 */

// ── 모델이 주는 인자 (Structured Outputs strict라 쓰지 않는 인자는 null) ──

const entryTypeArg = z.enum(['expense', 'income']).nullable();
/** 누가 적었는지 — 커플은 가계부 하나를 함께 쓴다. me=말하는 사람, partner=같은 커플의 상대 */
const authorArg = z.enum(['me', 'partner']).nullable();

export const readBudgetArgs = z.object({
  month: z.string().nullable(),
  category: z.string().nullable(),
});

export const readTotalsArgs = z.object({
  month: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  entryType: entryTypeArg,
  category: z.string().nullable(),
  author: authorArg,
  groupBy: z.enum(['category', 'month']).nullable(),
});

export const readEntriesArgs = z.object({
  month: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  entryType: entryTypeArg,
  category: z.string().nullable(),
  keyword: z.string().nullable(),
  amount: z.number().nullable(),
  author: authorArg,
  limit: z.number().int().nullable(),
});

export const readRecurringArgs = z.object({
  group: entryTypeArg,
});

export const readForecastArgs = z.object({
  date: z.string().nullable(),
  month: z.string().nullable(),
});

export type ReadBudgetArgs = z.infer<typeof readBudgetArgs>;
export type ReadTotalsArgs = z.infer<typeof readTotalsArgs>;
export type ReadEntriesArgs = z.infer<typeof readEntriesArgs>;
export type ReadRecurringArgs = z.infer<typeof readRecurringArgs>;
export type ReadForecastArgs = z.infer<typeof readForecastArgs>;

export const READ_TOOL_NAMES = [
  'read_budget',
  'read_totals',
  'read_entries',
  'read_recurring',
  'read_forecast',
] as const;
export type ReadToolName = (typeof READ_TOOL_NAMES)[number];

export function isReadTool(name: string): name is ReadToolName {
  return (READ_TOOL_NAMES as readonly string[]).includes(name);
}

/** 기간 합계에서 한 번에 볼 수 있는 가장 긴 기간(일) */
export const READ_RANGE_MAX_DAYS = 366;
/** 기간을 말하지 않은 내역 조회는 최근 이만큼(일)에서 찾는다 */
export const READ_RECENT_DAYS = 90;
export const READ_ENTRIES_DEFAULT = 10;
export const READ_ENTRIES_MAX = 20;
/** 결과에 넣는 묶음(카테고리·달) 수의 상한 */
const READ_GROUPS_MAX = 15;
/** 결과에 넣는 예산 줄 수의 상한 */
const READ_BUDGET_ROWS_MAX = 30;
const DESCRIPTION_MAX = 80;

// ── 읽어 온 값의 형태 ──

export type ReadEntry = {
  /** 기기 시간대 기준 날짜 (YYYY-MM-DD) */
  date: string;
  type: CashbookEntryType;
  category: string;
  /** 최소 단위 */
  amount: number;
  description: string;
  /** 적은 사람 — 말하는 사람이면 me, 같은 커플의 상대면 partner */
  author: 'me' | 'partner';
};

export type ReadCategory = {
  id: string;
  name: string;
  group: CategoryGroup;
  subGroup: CategorySubGroup;
  parentCategoryId: string | null;
  recurrence?: RecurringSchedule | null;
};

export type ReadBudgetItem = {
  categoryId: string;
  /** 'income' | 'expense' — 앞으로의 돈의 변동 지출 예산에서 지출만 고른다 */
  group?: string;
  /** 길이 12 (1월 = 0), 최소 단위 */
  monthlyAmounts: number[];
};

export type ReadFormat = { currency: CurrencyCode; locale: Locale };

export type Period = { start: string; end: string; month: string | null };

// ── 기간 ──

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function isDate(value: string | null): value is string {
  return !!value && DATE_RE.test(value) && dayjs(value).isValid();
}

export function isMonth(value: string | null): value is string {
  return !!value && MONTH_RE.test(value);
}

/**
 * 인자의 기간을 정한다. startDate+endDate가 있으면 그 범위(최대 READ_RANGE_MAX_DAYS일 — 넘으면 끝에서 자른다),
 * 없으면 month, 그것도 없으면 `fallback`(이번 달 또는 최근 READ_RECENT_DAYS일).
 */
export function resolvePeriod(
  args: { month: string | null; startDate?: string | null; endDate?: string | null },
  today: string,
  fallback: 'thisMonth' | 'recent'
): Period {
  const { startDate = null, endDate = null } = args;
  if (isDate(startDate) && isDate(endDate)) {
    const [from, to] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
    const earliest = dayjs(to)
      .subtract(READ_RANGE_MAX_DAYS - 1, 'day')
      .format('YYYY-MM-DD');
    return { start: from < earliest ? earliest : from, end: to, month: null };
  }
  const month = isMonth(args.month)
    ? args.month
    : fallback === 'thisMonth'
      ? today.slice(0, 7)
      : null;
  if (month) {
    const first = dayjs(`${month}-01`);
    return {
      start: first.format('YYYY-MM-DD'),
      end: first.endOf('month').format('YYYY-MM-DD'),
      month,
    };
  }
  return {
    start: dayjs(today)
      .subtract(READ_RECENT_DAYS - 1, 'day')
      .format('YYYY-MM-DD'),
    end: today,
    month: null,
  };
}

/** 기간을 내역 화면의 조건으로 */
function periodFilter(
  period: Period
): Pick<Extract<CashbookDestination, { page: 'history' }>, 'month' | 'startDate' | 'endDate'> {
  return period.month ? { month: period.month } : { startDate: period.start, endDate: period.end };
}

// ── 카테고리 ──

/** 이름으로 카테고리를 찾는다(앞뒤 공백 무시, 상위 카테고리 우선) */
export function resolveCategory(
  categories: ReadCategory[],
  name: string | null
): ReadCategory | null {
  const target = name?.trim();
  if (!target) return null;
  const matches = categories.filter((c) => c.name === target);
  return matches.find((c) => c.parentCategoryId === null) ?? matches[0] ?? null;
}

/** 내역은 카테고리 이름으로 적힌다 — 상위 카테고리면 하위 이름까지 함께 센다 */
function categoryNames(categories: ReadCategory[], category: ReadCategory): Set<string> {
  return new Set([
    category.name,
    ...categories.filter((c) => c.parentCategoryId === category.id).map((c) => c.name),
  ]);
}

function categoryNotFound(name: string, categories: ReadCategory[]) {
  return {
    error: 'categoryNotFound',
    category: name,
    knownCategories: categories.map((c) => c.name).slice(0, 80),
  };
}

// ── 결과 ──

export type ReadResult = {
  /** 모델에 그대로 넘길 결과(JSON) */
  output: Record<string, unknown>;
  /** 답 아래 "자세히 보기"로 붙일 화면 */
  destination: CashbookDestination;
  /** 내역을 읽었으면 답 아래 목록 카드로 보여 줄 내역 */
  list?: AssistantEntryList;
};

function moneyOf(format: ReadFormat) {
  return (minor: number) => formatMoney(minor, format);
}

function sumOf(entries: ReadEntry[]): number {
  return entries.reduce((sum, e) => sum + e.amount, 0);
}

export type BudgetRow = {
  category: string;
  group: CategoryGroup;
  budget: string | null;
  spent: string;
  remaining: string | null;
  overBudget: boolean;
};

export type BudgetOutput = {
  month: string;
  hasBudget: boolean;
  rows: BudgetRow[];
  /** 저축·투자를 뺀 지출 예산·쓴 돈 */
  totalExpenseBudget: string;
  totalExpenseSpent: string;
  /** 저축·투자 예산과 모은 돈 */
  savingBudgetTotal: string;
  savingTotal: string;
};

/**
 * 그 달의 예산과 쓴 돈. 카테고리를 말했으면 그 카테고리만(예산이 없어도 쓴 돈은 알려 준다),
 * 아니면 예산을 정한 카테고리 전부와 지출 예산·지출 합계.
 */
export function summarizeBudget(
  args: ReadBudgetArgs,
  data: { categories: ReadCategory[]; items: ReadBudgetItem[]; entries: ReadEntry[] },
  context: { today: string } & ReadFormat
): ReadResult {
  const money = moneyOf(context);
  const month = isMonth(args.month) ? args.month : context.today.slice(0, 7);
  const monthIndex = Number(month.slice(5, 7)) - 1;
  const { categories, items, entries } = data;
  const target = resolveCategory(categories, args.category);
  if (args.category?.trim() && !target) {
    return {
      output: { month, ...categoryNotFound(args.category, categories) },
      destination: { page: 'planItems', group: 'expense' },
    };
  }

  const budgetOf = (categoryId: string) => {
    const amount = items.find((i) => i.categoryId === categoryId)?.monthlyAmounts[monthIndex] ?? 0;
    return amount > 0 ? amount : null;
  };
  const spentOf = (category: ReadCategory) => {
    const names = categoryNames(categories, category);
    return sumOf(entries.filter((e) => e.type === category.group && names.has(e.category)));
  };
  const rowOf = (category: ReadCategory): BudgetRow => {
    const budget = budgetOf(category.id);
    const spent = spentOf(category);
    return {
      category: category.name,
      group: category.group,
      budget: budget === null ? null : money(budget),
      spent: money(spent),
      remaining: budget === null ? null : money(budget - spent),
      // 저축·투자는 예산보다 많이 모아도 초과가 아니다
      overBudget:
        budget !== null &&
        category.group === 'expense' &&
        category.subGroup !== 'saving' &&
        spent > budget,
    };
  };

  const budgeted = categories.filter((c) => budgetOf(c.id) !== null);
  const rows = target
    ? [rowOf(target)]
    : [...budgeted]
        .sort((a, b) => (a.group === b.group ? 0 : a.group === 'expense' ? -1 : 1))
        .slice(0, READ_BUDGET_ROWS_MAX)
        .map(rowOf);
  const budgetSum = (list: ReadCategory[]) =>
    list.reduce((sum, c) => sum + (budgetOf(c.id) ?? 0), 0);
  const expenseBudgeted = budgeted.filter((c) => c.group === 'expense');
  const flows = sumEntryFlows(entries, savingCategoryNames(categories));
  const output: BudgetOutput = {
    month,
    hasBudget: target ? budgetOf(target.id) !== null : budgeted.length > 0,
    rows,
    totalExpenseBudget: money(budgetSum(expenseBudgeted.filter((c) => c.subGroup !== 'saving'))),
    totalExpenseSpent: money(flows.expense),
    savingBudgetTotal: money(budgetSum(expenseBudgeted.filter((c) => c.subGroup === 'saving'))),
    savingTotal: money(flows.saving),
  };
  return {
    output,
    destination: { page: 'planItems', group: target?.group ?? 'expense' },
  };
}

export type TotalsOutput = {
  period: { start: string; end: string };
  entryType: CashbookEntryType | null;
  category: string | null;
  author: 'me' | 'partner' | null;
  /** 저축·투자를 뺀 건수. 저축·투자 카테고리를 콕 집어 물었으면 그 건수 */
  count: number;
  expenseTotal: string | null;
  incomeTotal: string | null;
  /** 모은 돈(저축·투자). expenseTotal 에 들어 있지 않다 */
  savingTotal: string | null;
  /** 카테고리별 묶음이고 완결된 달이 2개 이상이면 monthlyAverage(합계 ÷ 달 수)를 함께 싣는다 */
  groups: { key: string; total: string; count: number; monthlyAverage?: string }[];
  /**
   * 기간이 1일~말일로 끝난 달 2개 이상(이번 달처럼 진행 중인 달은 빼고)이면 그 달 수. 아니면 null.
   * 월 예산과 견줄 때 모델이 직접 나누지 않게 평균을 함께 준다.
   */
  fullMonths: number | null;
  expenseMonthlyAverage: string | null;
  incomeMonthlyAverage: string | null;
  savingMonthlyAverage: string | null;
  /** 기간이 길어 앞쪽 내역을 다 읽지 못했다 */
  truncated: boolean;
};

/**
 * 기간이 1일에 시작해 말일에 끝나고 그 말일이 오늘보다 앞이면(모두 끝난 달) 달 수. 2달 미만이면 null —
 * 한 달짜리는 합계가 곧 그 달 값이라 평균이 필요 없다.
 */
export function completedMonthCount(
  period: { start: string; end: string },
  today: string
): number | null {
  const start = dayjs(period.start);
  const end = dayjs(period.end);
  if (start.date() !== 1) return null;
  if (!end.isSame(end.endOf('month'), 'day')) return null;
  if (!end.isBefore(dayjs(today), 'day')) return null;
  const months = end.diff(start, 'month') + 1;
  return months >= 2 ? months : null;
}

/** 기간의 건수·합계와, 원하면 카테고리별·달별 묶음 */
export function summarizeTotals(
  args: ReadTotalsArgs,
  data: { categories: ReadCategory[]; entries: ReadEntry[]; truncated: boolean },
  context: { today: string } & ReadFormat
): ReadResult {
  const money = moneyOf(context);
  const period = resolvePeriod(args, context.today, 'thisMonth');
  const { categories } = data;
  const target = resolveCategory(categories, args.category);
  const destination: CashbookDestination = {
    page: 'history',
    ...periodFilter(period),
    ...(args.entryType ? { type: args.entryType } : {}),
    ...(target ? { category: target.name } : {}),
    ...(args.author ? { author: args.author } : {}),
  };
  if (args.category?.trim() && !target) {
    return { output: categoryNotFound(args.category, categories), destination };
  }

  const names = target ? categoryNames(categories, target) : null;
  const found = data.entries.filter(
    (e) =>
      (!args.entryType || e.type === args.entryType) &&
      (!names || names.has(e.category)) &&
      (!args.author || e.author === args.author)
  );
  const savingNames = savingCategoryNames(categories);
  const flows = sumEntryFlows(found, savingNames);
  // 저축·투자는 쓴 돈이 아니라 건수·묶음에서 뺀다. 그 카테고리를 콕 집어 물었을 때만 그 내역으로 센다
  const isSavingTarget = target?.group === 'expense' && target.subGroup === 'saving';
  const matched = isSavingTarget ? found : found.filter((e) => !isSavingEntry(e, savingNames));
  const hasExpense = args.entryType !== 'income' && !isSavingTarget;

  const fullMonths = completedMonthCount(period, context.today);
  const average = (sum: number) => (fullMonths ? money(Math.round(sum / fullMonths)) : null);

  let groups: TotalsOutput['groups'] = [];
  if (args.groupBy) {
    const byKey = new Map<string, ReadEntry[]>();
    for (const entry of matched) {
      const key = args.groupBy === 'category' ? entry.category : entry.date.slice(0, 7);
      byKey.set(key, [...(byKey.get(key) ?? []), entry]);
    }
    groups = [...byKey.entries()]
      .map(([key, list]) => ({ key, sum: sumOf(list), count: list.length }))
      .sort((a, b) => (args.groupBy === 'month' ? a.key.localeCompare(b.key) : b.sum - a.sum))
      .slice(0, READ_GROUPS_MAX)
      .map(({ key, sum, count }) => ({
        key,
        total: money(sum),
        count,
        ...(fullMonths && args.groupBy === 'category'
          ? { monthlyAverage: money(Math.round(sum / fullMonths)) }
          : {}),
      }));
  }

  const output: TotalsOutput = {
    period: { start: period.start, end: period.end },
    entryType: args.entryType,
    category: target?.name ?? null,
    author: args.author,
    count: matched.length,
    expenseTotal: hasExpense ? money(flows.expense) : null,
    incomeTotal: args.entryType === 'expense' ? null : money(flows.income),
    savingTotal: args.entryType === 'income' ? null : money(flows.saving),
    groups,
    fullMonths,
    expenseMonthlyAverage: hasExpense ? average(flows.expense) : null,
    incomeMonthlyAverage: args.entryType === 'expense' ? null : average(flows.income),
    savingMonthlyAverage: args.entryType === 'income' ? null : average(flows.saving),
    truncated: data.truncated,
  };
  return { output, destination };
}

export type EntriesOutput = {
  period: { start: string; end: string };
  matchedCount: number;
  /** 조건에 맞은 내역 전부(목록에 담긴 것만이 아니라)의 합계 — "얼마 썼어?"에 모델이 직접 더하지 않게 한다 */
  expenseTotal: string;
  incomeTotal: string;
  /** 모은 돈(저축·투자). expenseTotal 에 들어 있지 않다 */
  savingTotal: string;
  entries: {
    date: string;
    type: CashbookEntryType;
    category: string;
    amount: string;
    description: string;
    author: 'me' | 'partner';
  }[];
  truncated: boolean;
};

/** 조건에 맞는 최근 내역(최신순) */
export function summarizeEntries(
  args: ReadEntriesArgs,
  data: { categories: ReadCategory[]; entries: ReadEntry[]; truncated: boolean },
  context: { today: string } & ReadFormat
): ReadResult {
  const money = moneyOf(context);
  const period = resolvePeriod(args, context.today, 'recent');
  const { categories } = data;
  const target = resolveCategory(categories, args.category);
  const destination: CashbookDestination = {
    page: 'history',
    ...periodFilter(period),
    ...(args.entryType ? { type: args.entryType } : {}),
    ...(target ? { category: target.name } : {}),
    ...(args.keyword?.trim() ? { keyword: args.keyword.trim().slice(0, 40) } : {}),
    ...(args.author ? { author: args.author } : {}),
  };
  if (args.category?.trim() && !target) {
    return { output: categoryNotFound(args.category, categories), destination };
  }

  const names = target ? categoryNames(categories, target) : null;
  const keyword = args.keyword?.trim().toLowerCase() || null;
  const amount =
    args.amount !== null && Number.isFinite(args.amount) && args.amount > 0
      ? toMinorUnits(args.amount, context.currency)
      : null;
  const limit = Math.min(Math.max(args.limit ?? READ_ENTRIES_DEFAULT, 1), READ_ENTRIES_MAX);
  const matched = data.entries
    .filter(
      (e) =>
        (!args.entryType || e.type === args.entryType) &&
        (!names || names.has(e.category)) &&
        (!keyword || e.description.toLowerCase().includes(keyword)) &&
        (amount === null || e.amount === amount) &&
        (!args.author || e.author === args.author)
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const flows = sumEntryFlows(matched, savingCategoryNames(categories));
  const output: EntriesOutput = {
    period: { start: period.start, end: period.end },
    matchedCount: matched.length,
    expenseTotal: money(flows.expense),
    incomeTotal: money(flows.income),
    savingTotal: money(flows.saving),
    entries: matched.slice(0, limit).map((e) => ({
      date: e.date,
      type: e.type,
      category: e.category,
      amount: money(e.amount),
      description: e.description.slice(0, DESCRIPTION_MAX),
      author: e.author,
    })),
    truncated: data.truncated,
  };
  const list: AssistantEntryList = {
    matchedCount: matched.length,
    entries: matched.slice(0, limit).map((e) => ({
      date: e.date,
      type: e.type,
      category: e.category.slice(0, 60),
      description: e.description.slice(0, DESCRIPTION_MAX),
      amount: e.amount,
      author: e.author,
    })),
  };
  return { output, destination, list };
}

/** 오늘이거나 그 뒤의 가장 가까운 발생일(1년 안에 없으면 null) */
export function nextOccurrence(schedule: RecurringSchedule, today: string): string | null {
  const day = dayjs(today);
  for (let offset = 0; offset <= 12; offset += 1) {
    const date = occurrenceDateInMonth(schedule, day.startOf('month').add(offset, 'month'));
    if (date && !date.isBefore(day, 'day')) return date.format('YYYY-MM-DD');
  }
  return null;
}

export type RecurringOutput = {
  today: string;
  items: {
    category: string;
    group: CategoryGroup;
    /** 사람이 읽는 주기("매월 25일"). ko에서만 넣는다 — en은 아래 값으로 말한다 */
    schedule?: string;
    dayOfMonth: number | null;
    week: number | null;
    weekday: number | null;
    intervalMonths: number;
    expectedAmount: string | null;
    nextDate: string | null;
    /** 다음 달에 생기는 날. 격월 등으로 다음 달엔 없으면 null */
    nextMonthDate: string | null;
    autoRecord: boolean;
  }[];
  /** 오늘부터 이번 달 말까지 남은 발생 */
  remainingThisMonth: { count: number; expectedExpense: string; expectedIncome: string };
  /** 다음 달 한 달 동안의 발생 — "다음 달에 얼마 나가?"는 이 값으로 답한다 */
  nextMonth: { month: string; count: number; expectedExpense: string; expectedIncome: string };
};

/** 켜 둔 고정 지출·정기 수입의 발생일·예상 금액, 이번 달에 남은 것 */
export function summarizeRecurring(
  args: ReadRecurringArgs,
  data: { categories: ReadCategory[] },
  context: { today: string } & ReadFormat
): ReadResult {
  const money = moneyOf(context);
  const monthEnd = dayjs(context.today).endOf('month').format('YYYY-MM-DD');
  const nextMonthStart = dayjs(context.today).startOf('month').add(1, 'month');
  const active = data.categories
    .filter(
      (c) =>
        c.recurrence?.enabled &&
        RECURRENCE_SUBGROUPS.includes(c.subGroup) &&
        (!args.group || c.group === args.group)
    )
    .map((c) => ({
      category: c,
      schedule: c.recurrence!,
      next: nextOccurrence(c.recurrence!, context.today),
      nextMonthDate:
        occurrenceDateInMonth(c.recurrence!, nextMonthStart)?.format('YYYY-MM-DD') ?? null,
    }))
    .sort((a, b) => (a.next ?? '9999').localeCompare(b.next ?? '9999'));

  const remaining = active.filter((item) => item.next !== null && item.next <= monthEnd);
  const nextMonthItems = active.filter((item) => item.nextMonthDate !== null);
  const expectedOf = (group: CategoryGroup, list: typeof active = remaining) =>
    list
      .filter((item) => item.category.group === group)
      .reduce((sum, item) => sum + (item.schedule.expectedAmount ?? 0), 0);

  const output: RecurringOutput = {
    today: context.today,
    items: active.map(({ category, schedule, next, nextMonthDate }) => ({
      category: category.name,
      group: category.group,
      ...(context.locale === 'ko'
        ? { schedule: formatRecurrence({ ...schedule, leadDays: 0 }, KO_RECURRENCE_LABELS) }
        : {}),
      dayOfMonth: schedule.kind === 'dayOfMonth' ? (schedule.dayOfMonth ?? null) : null,
      week: schedule.kind === 'nthWeekday' ? (schedule.week ?? null) : null,
      weekday: schedule.kind === 'nthWeekday' ? (schedule.weekday ?? null) : null,
      intervalMonths: schedule.intervalMonths ?? 1,
      expectedAmount:
        schedule.expectedAmount != null && schedule.expectedAmount > 0
          ? money(schedule.expectedAmount)
          : null,
      nextDate: next,
      nextMonthDate,
      autoRecord: schedule.autoRecord ?? false,
    })),
    remainingThisMonth: {
      count: remaining.length,
      expectedExpense: money(expectedOf('expense')),
      expectedIncome: money(expectedOf('income')),
    },
    nextMonth: {
      month: nextMonthStart.format('YYYY-MM'),
      count: nextMonthItems.length,
      expectedExpense: money(expectedOf('expense', nextMonthItems)),
      expectedIncome: money(expectedOf('income', nextMonthItems)),
    },
  };
  return { output, destination: { page: 'cashflow' } };
}

// ── 앞으로의 돈 (docs/pages/inner/cashbook-forecast.md 「말랑이」) ──

/** 다가오는 돈 목록에 넣는 건수 상한 */
const FORECAST_UPCOMING_MAX = 10;

export type ForecastOutput = {
  today: string;
  /** balance: 잔액을 입력한 커플(금액이 잔액) / change: 잔액이 없어 오늘부터 늘고 준 양 */
  mode: 'balance' | 'change';
  todayBalance: string | null;
  balanceSetOn: string | null;
  balanceStale: boolean;
  horizonEnd: string;
  end: { date: string; balance: string };
  lowest: { date: string; balance: string; belowZero: boolean };
  at?: { date: string; balance: string };
  months: {
    month: string;
    inflow: string;
    outflow: string;
    variableSpending: string;
    endBalance: string;
  }[];
  upcoming: {
    date: string;
    label: string;
    type: CashbookEntryType;
    amount: string;
    source: 'recurring' | 'plan' | 'entry';
  }[];
  variableBasis: Forecast['variableBasis'];
  error?: 'outOfRange';
};

const ymd = (date: Date) => dayjs(date).format('YYYY-MM-DD');

/**
 * 예측(assembleForecast 결과) → 모델에 줄 결과. 끝·최저점은 3개월 뒤까지 본다(물은 날이 더 뒤면 그날까지).
 * date·month를 물었으면 그 날(달은 마지막 날, 기간 끝을 넘지 않게)의 잔액을 at으로 준다. 오늘 이전이거나 기간 뒤면 error: outOfRange(나머지 값은 그대로 준다).
 */
export function summarizeForecast(
  args: ReadForecastArgs,
  forecast: Forecast,
  context: { today: string } & ReadFormat
): ReadResult {
  const money = moneyOf(context);
  const first = forecast.days[0];
  const last = forecast.days[forecast.days.length - 1];
  const horizonEnd = ymd(last.date);

  let error: ForecastOutput['error'];
  let at: ForecastOutput['at'];
  let atKey: string | null = null;
  const asked = isDate(args.date)
    ? args.date
    : isMonth(args.month)
      ? dayjs(`${args.month}-01`).endOf('month').format('YYYY-MM-DD')
      : null;
  if (asked) {
    // 달을 물었고 그 달이 기간 안에서 시작하면 기간 끝까지로 줄인다
    const clipped =
      !isDate(args.date) && asked > horizonEnd && args.month! <= horizonEnd.slice(0, 7)
        ? horizonEnd
        : asked;
    const day = forecast.days.find((d) => ymd(d.date) === clipped);
    if (day) {
      at = { date: clipped, balance: money(day.balance) };
      atKey = clipped;
    } else error = 'outOfRange';
  }

  const view = viewForecast(forecast, atKey);
  const untilKey = ymd(view.until);
  const endDay = forecast.days.find((d) => d.key === untilKey) ?? last;

  const output: ForecastOutput = {
    today: ymd(first.date),
    mode: forecast.mode === 'balance' ? 'balance' : 'change',
    todayBalance: forecast.mode === 'balance' ? money(forecast.todayBalance) : null,
    balanceSetOn: forecast.anchorDate ? ymd(forecast.anchorDate) : null,
    balanceStale: forecast.isStale,
    horizonEnd,
    end: { date: ymd(endDay.date), balance: money(endDay.balance) },
    lowest: {
      date: ymd(view.lowest.date),
      balance: money(view.lowest.balance),
      belowZero: forecast.mode === 'balance' && view.lowest.balance < 0,
    },
    ...(at ? { at } : {}),
    months: forecast.months
      .filter((m) => m.key <= untilKey.slice(0, 7))
      .map((m) => ({
        month: m.key,
        inflow: money(m.inflow),
        outflow: money(m.outflow),
        variableSpending: money(m.variable),
        endBalance: money(m.endBalance),
      })),
    upcoming: view.items.slice(0, FORECAST_UPCOMING_MAX).map((item) => ({
      date: ymd(item.date),
      label: (item.label || item.category).slice(0, DESCRIPTION_MAX),
      type: item.type,
      amount: money(item.amount),
      source: item.source === 'recurrence' ? 'recurring' : item.source,
    })),
    variableBasis: forecast.variableBasis,
    ...(error ? { error } : {}),
  };
  return { output, destination: { page: 'cashflow' } };
}
