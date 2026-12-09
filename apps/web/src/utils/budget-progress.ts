import type { CategorySubGroup } from '@uandi/cashbook-core';

/** 예산 소진 단계 — 80% / 100% / 120%. 경고 배너·토스트와 예산 진행 바가 같은 임계선을 쓴다 */
export type BudgetThreshold = 'safe' | 'warn80' | 'over100' | 'over120';

export function getBudgetThreshold(budget: number, actual: number): BudgetThreshold {
  if (budget <= 0) return 'safe';
  const ratio = actual / budget;
  if (ratio >= 1.2) return 'over120';
  if (ratio >= 1.0) return 'over100';
  if (ratio >= 0.8) return 'warn80';
  return 'safe';
}

export type BudgetProgressScope = 'all' | 'fixed' | 'variable';

export type BudgetProgressRow = {
  /** 상위 카테고리 id */
  categoryId: string;
  name: string;
  /** 상위 + 하위 예산 합 */
  budget: number;
  /** 상위 + 하위 지출 합 */
  spent: number;
  /**
   * 예산을 고칠 때 열 항목의 카테고리 id. 이 줄의 예산이 항목 하나에서만 나오면 그 카테고리,
   * 상위·하위 여러 항목의 합이면 null(어느 것을 고칠지 정할 수 없다).
   */
  editCategoryId: string | null;
};

export type BudgetProgress = {
  /** 범위 안 예산 합 */
  budget: number;
  /** 예산이 있는 카테고리의 지출 합 */
  spent: number;
  /** 예산이 없는 카테고리(메타에 없는 이름 포함)의 지출 합 */
  unbudgetedSpent: number;
  /** 변동 지출만의 예산·지출 — 하루 쓸 수 있는 돈 계산용 */
  variableBudget: number;
  variableSpent: number;
  /** 예산이 있는 상위 카테고리, 소진율 내림차순 */
  rows: BudgetProgressRow[];
};

type ProgressCategory = {
  id: string;
  group: string;
  subGroup: CategorySubGroup;
  name: string;
  parentCategoryId?: string | null;
};

type ProgressBudgetItem = { categoryId: string; group: string; budgetAmount: number };

type ProgressEntry = { type: string; amount: number; category: string };

/**
 * 그 달 지출을 예산과 견준다 (docs/pages/02-dashboard.md 「예산 진행」).
 * - 하위 카테고리의 예산·지출은 상위에 합친다.
 * - 합계의 쓴 돈은 예산이 있는 카테고리 것만 — 예산 없는 지출은 `unbudgetedSpent`로 따로 낸다.
 * - 범위(고정/변동)는 상위 카테고리의 구분을 따른다. 메타에 없는 카테고리 지출은 변동으로 본다.
 * 범위 안에 0보다 큰 예산이 없으면 null.
 */
export function computeBudgetProgress(args: {
  entries: ProgressEntry[];
  budgetItems: ProgressBudgetItem[];
  categories: ProgressCategory[];
  scope: BudgetProgressScope;
}): BudgetProgress | null {
  const { entries, budgetItems, scope } = args;
  const categories = args.categories.filter((c) => c.group === 'expense');
  const byId = new Map(categories.map((c) => [c.id, c]));
  const byName = new Map(categories.map((c) => [c.name, c]));
  // 상위가 지워진 하위는 스스로를 상위로 친다
  const topOf = (c: ProgressCategory) =>
    (c.parentCategoryId ? byId.get(c.parentCategoryId) : undefined) ?? c;
  const isFixed = (c: ProgressCategory) => c.subGroup === 'fixed_expense';
  const inScope = (fixed: boolean) => scope === 'all' || (scope === 'fixed') === fixed;

  type Family = Omit<BudgetProgressRow, 'editCategoryId'> & { fixed: boolean; itemIds: string[] };
  const families = new Map<string, Family>();
  const familyOf = (top: ProgressCategory) => {
    let family = families.get(top.id);
    if (!family) {
      family = {
        categoryId: top.id,
        name: top.name,
        budget: 0,
        spent: 0,
        fixed: isFixed(top),
        itemIds: [],
      };
      families.set(top.id, family);
    }
    return family;
  };

  for (const item of budgetItems) {
    if (item.group !== 'expense' || !(item.budgetAmount > 0)) continue;
    const category = byId.get(item.categoryId);
    if (!category) continue; // 지워진 카테고리의 예산은 세지 않는다
    const family = familyOf(topOf(category));
    family.budget += item.budgetAmount;
    family.itemIds.push(category.id);
  }

  let orphanSpent = 0;
  for (const entry of entries) {
    if (entry.type !== 'expense') continue;
    const category = byName.get(entry.category);
    if (!category) {
      orphanSpent += entry.amount;
      continue;
    }
    familyOf(topOf(category)).spent += entry.amount;
  }

  const scoped = [...families.values()].filter((f) => inScope(f.fixed));
  const budgeted = scoped.filter((f) => f.budget > 0);
  const budget = budgeted.reduce((sum, f) => sum + f.budget, 0);
  if (budget <= 0) return null;

  const variable = budgeted.filter((f) => !f.fixed);
  const unbudgetedSpent =
    scoped.filter((f) => f.budget <= 0).reduce((sum, f) => sum + f.spent, 0) +
    (inScope(false) ? orphanSpent : 0);

  return {
    budget,
    spent: budgeted.reduce((sum, f) => sum + f.spent, 0),
    unbudgetedSpent,
    variableBudget: variable.reduce((sum, f) => sum + f.budget, 0),
    variableSpent: variable.reduce((sum, f) => sum + f.spent, 0),
    rows: budgeted
      .map(({ categoryId, name, budget: b, spent, itemIds }) => ({
        categoryId,
        name,
        budget: b,
        spent,
        editCategoryId: itemIds.length === 1 ? itemIds[0] : null,
      }))
      .sort((a, b) => b.spent / b.budget - a.spent / a.budget || b.budget - a.budget),
  };
}

/**
 * 변동 지출 예산에서 남은 돈을 오늘 포함 남은 일수로 나눈 값.
 * 변동 예산이 없거나 남은 돈이 없으면 null.
 */
export function dailyAllowance(
  progress: Pick<BudgetProgress, 'variableBudget' | 'variableSpent'>,
  daysLeft: number
): number | null {
  const remaining = progress.variableBudget - progress.variableSpent;
  if (progress.variableBudget <= 0 || remaining <= 0 || daysLeft <= 0) return null;
  return Math.floor(remaining / daysLeft);
}
