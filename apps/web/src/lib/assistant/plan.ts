import type { AiPreferences } from '@uandi/ui';
import type {
  AiSettingChange,
  AiSettingSection,
  CategoryFieldChange,
  CategoryProposalUpdate,
} from '@/components/cashbook/assistant/assistant-types';
import type { AnnualPlanItem, CashbookCategory, CategorySubGroup } from '@/types';
import type { AssistantAction, AssistantAiSettingChange, AssistantCategory } from './protocol';

/**
 * 말랑이가 고른 동작을 지금의 가계부 상태(카테고리·AI 설정·예산)에 맞춰 풀어내는 순수 함수들.
 * 화면에 보여 줄 확인 카드의 내용과, 확정했을 때 저장할 값을 만든다.
 */

// ── 카테고리 ──

export function toAssistantCategories(categories: CashbookCategory[]): AssistantCategory[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  return categories.map((c) => ({
    name: c.name,
    group: c.group,
    subGroup: c.subGroup,
    parentName: c.parentCategoryId ? (byId.get(c.parentCategoryId)?.name ?? null) : null,
    ...(c.description ? { description: c.description } : {}),
    ...(c.examples && c.examples.length > 0 ? { examples: c.examples } : {}),
  }));
}

/**
 * 이름으로 카테고리를 찾는다. 같은 이름이 여러 구분에 있으면 `subGroup`으로 고르고,
 * 그래도 여럿이면 목록에서 먼저 나오는 것(상위 카테고리 우선)을 쓴다.
 */
export function findCategoryByName(
  categories: CashbookCategory[],
  name: string,
  subGroup?: CategorySubGroup | null
): CashbookCategory | null {
  const target = name.trim();
  const matches = categories.filter((c) => c.name === target);
  const scoped = subGroup ? matches.filter((c) => c.subGroup === subGroup) : matches;
  const pool = scoped.length > 0 ? scoped : matches;
  return pool.find((c) => c.parentCategoryId === null) ?? pool[0] ?? null;
}

type UpdateCategoryAction = Extract<AssistantAction, { type: 'updateCategory' }>;

/** 수정 동작에서 실제로 바뀌는 항목만 골라낸다(지금 값과 같은 것은 뺀다). */
export function planCategoryUpdate(
  category: CashbookCategory,
  action: UpdateCategoryAction
): { update: CategoryProposalUpdate; changes: CategoryFieldChange[] } {
  const update: CategoryProposalUpdate = {};
  const changes: CategoryFieldChange[] = [];

  if (action.name !== null && action.name !== category.name) {
    update.name = action.name;
    changes.push({ field: 'name', before: category.name, after: action.name });
  }
  const description = category.description ?? '';
  if (action.description !== null && action.description !== description) {
    update.description = action.description;
    changes.push({ field: 'description', before: description, after: action.description });
  }
  if (action.icon !== null && action.icon !== category.icon) {
    update.icon = action.icon;
    changes.push({ field: 'icon', before: category.icon, after: action.icon });
  }
  const examples = category.examples ?? [];
  if (action.examples !== null && action.examples.join('\n') !== examples.join('\n')) {
    update.examples = action.examples;
    changes.push({
      field: 'examples',
      before: examples.join(', '),
      after: action.examples.join(', '),
    });
  }
  return { update, changes };
}

// ── AI 설정 ──

/** 이 변경이 효과를 내려면 켜져 있어야 하는 섹션 (끄거나 빼는 변경은 해당 없음) */
function sectionNeeding(change: AssistantAiSettingChange): AiSettingSection | null {
  switch (change.kind) {
    case 'addCategoryRule':
    case 'addTransferKeyword':
      return 'parseEntries';
    case 'excludeCategory':
      return 'cashflowPrediction';
    case 'setOption':
      return change.field === 'enabled' ? null : change.section;
    default:
      return null;
  }
}

function optionValue(prefs: AiPreferences, section: AiSettingSection, field: string): string {
  const value = (prefs[section] as Record<string, unknown>)[field];
  return typeof value === 'boolean' ? String(value) : typeof value === 'string' ? value : '';
}

/**
 * 모델이 요청한 변경을 지금 설정과 비교해 확인 카드에 보여 줄 목록으로 만든다.
 * - 이미 그렇게 되어 있는 변경은 뺀다.
 * - 규칙·키워드·옵션을 더하는데 그 섹션의 맞춤 설정이 꺼져 있으면 "켜기"를 함께 넣는다(꺼져 있으면 효과가 없다).
 */
export function planAiSettingChanges(
  prefs: AiPreferences,
  requested: AssistantAiSettingChange[]
): AiSettingChange[] {
  const planned: AiSettingChange[] = [];
  const needsEnabled = new Set<AiSettingSection>();

  for (const change of requested) {
    switch (change.kind) {
      case 'addCategoryRule': {
        const exists = prefs.parseEntries.categoryRules.some(
          (r) => r.match === change.match && r.category === change.category
        );
        if (exists) continue;
        planned.push({ kind: change.kind, match: change.match, category: change.category });
        break;
      }
      case 'removeCategoryRule': {
        const rule = prefs.parseEntries.categoryRules.find((r) => r.match === change.match);
        if (!rule) continue;
        planned.push({ kind: change.kind, match: rule.match, category: rule.category });
        break;
      }
      case 'addTransferKeyword':
      case 'removeTransferKeyword': {
        const has = prefs.parseEntries.transferKeywords.includes(change.keyword);
        if (has === (change.kind === 'addTransferKeyword')) continue;
        planned.push({ kind: change.kind, keyword: change.keyword });
        break;
      }
      case 'excludeCategory':
      case 'includeCategory': {
        const has = prefs.cashflowPrediction.excludedCategories.includes(change.category);
        if (has === (change.kind === 'excludeCategory')) continue;
        planned.push({ kind: change.kind, category: change.category });
        break;
      }
      case 'setOption': {
        const before = optionValue(prefs, change.section, change.field);
        if (before === change.value) continue;
        planned.push({
          kind: 'setOption',
          section: change.section,
          field: change.field,
          before,
          after: change.value,
        });
        break;
      }
    }
    const section = sectionNeeding(change);
    if (section) needsEnabled.add(section);
  }

  const enabling: AiSettingChange[] = [];
  for (const section of needsEnabled) {
    const explicit = planned.some(
      (c) => c.kind === 'setOption' && c.section === section && c.field === 'enabled'
    );
    if (!explicit && !prefs[section].enabled) {
      enabling.push({
        kind: 'setOption',
        section,
        field: 'enabled',
        before: 'false',
        after: 'true',
      });
    }
  }
  return [...enabling, ...planned];
}

/** 확인한 변경을 설정에 적용한다. 저장 전에 서버가 `aiPreferencesSchema`로 다시 정리한다. */
export function applyAiSettingChanges(
  prefs: AiPreferences,
  changes: AiSettingChange[]
): AiPreferences {
  const next: AiPreferences = {
    analyzeSpending: { ...prefs.analyzeSpending },
    cashflowPrediction: {
      ...prefs.cashflowPrediction,
      excludedCategories: [...prefs.cashflowPrediction.excludedCategories],
    },
    parseEntries: {
      ...prefs.parseEntries,
      categoryRules: [...prefs.parseEntries.categoryRules],
      transferKeywords: [...prefs.parseEntries.transferKeywords],
    },
  };

  for (const change of changes) {
    switch (change.kind) {
      case 'addCategoryRule':
        // 같은 글자의 규칙이 있으면 새 카테고리로 바꾼다
        next.parseEntries.categoryRules = [
          ...next.parseEntries.categoryRules.filter((r) => r.match !== change.match),
          { match: change.match, category: change.category },
        ];
        break;
      case 'removeCategoryRule':
        next.parseEntries.categoryRules = next.parseEntries.categoryRules.filter(
          (r) => r.match !== change.match
        );
        break;
      case 'addTransferKeyword':
        if (!next.parseEntries.transferKeywords.includes(change.keyword)) {
          next.parseEntries.transferKeywords.push(change.keyword);
        }
        break;
      case 'removeTransferKeyword':
        next.parseEntries.transferKeywords = next.parseEntries.transferKeywords.filter(
          (k) => k !== change.keyword
        );
        break;
      case 'excludeCategory':
        if (!next.cashflowPrediction.excludedCategories.includes(change.category)) {
          next.cashflowPrediction.excludedCategories.push(change.category);
        }
        break;
      case 'includeCategory':
        next.cashflowPrediction.excludedCategories =
          next.cashflowPrediction.excludedCategories.filter((c) => c !== change.category);
        break;
      case 'setOption': {
        const section = next[change.section] as Record<string, unknown>;
        section[change.field] = change.field === 'enabled' ? change.after === 'true' : change.after;
        break;
      }
    }
  }
  return next;
}

// ── 예산 ──

type BudgetItem = Pick<AnnualPlanItem, 'categoryId' | 'annualAmount'>;

/** 대화로 예산을 정하는 대상: 지출 카테고리 전부(목록 순서). */
export function budgetTargets(categories: CashbookCategory[]): CashbookCategory[] {
  return categories.filter((c) => c.group === 'expense');
}

function hasBudget(items: BudgetItem[], categoryId: string): boolean {
  return items.some((item) => item.categoryId === categoryId && item.annualAmount > 0);
}

/** 지금 정해져 있는 월 평균 예산. 없으면(0 포함) null */
export function currentMonthlyBudget(items: BudgetItem[], categoryId: string): number | null {
  const item = items.find((i) => i.categoryId === categoryId);
  return item && item.annualAmount > 0 ? Math.round(item.annualAmount / 12) : null;
}

export function budgetProgress(
  categories: CashbookCategory[],
  items: BudgetItem[]
): { done: number; total: number } {
  const targets = budgetTargets(categories);
  return { done: targets.filter((c) => hasBudget(items, c.id)).length, total: targets.length };
}

/**
 * 다음에 예산을 물어볼 카테고리 — 아직 예산이 없는 첫 지출 카테고리.
 * `afterCategoryId`를 주면 그 카테고리 다음부터 찾는다(방금 정했거나 건너뛴 카테고리).
 * 더 없으면 null.
 */
export function nextBudgetCategory(
  categories: CashbookCategory[],
  items: BudgetItem[],
  afterCategoryId?: string | null
): CashbookCategory | null {
  const targets = budgetTargets(categories);
  const start = afterCategoryId ? targets.findIndex((c) => c.id === afterCategoryId) + 1 : 0;
  return targets.slice(start).find((c) => !hasBudget(items, c.id)) ?? null;
}
