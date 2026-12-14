import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeBudgetProgress, dailyAllowance, getBudgetThreshold } from '@/utils/budget-progress';

const CATEGORIES = [
  { id: 'food', group: 'expense', subGroup: 'variable_common', name: '식비' },
  {
    id: 'dining',
    group: 'expense',
    subGroup: 'variable_common',
    name: '외식',
    parentCategoryId: 'food',
  },
  { id: 'shop', group: 'expense', subGroup: 'variable_personal', name: '쇼핑' },
  { id: 'rent', group: 'expense', subGroup: 'fixed_expense', name: '월세' },
  { id: 'salary', group: 'income', subGroup: 'regular_income', name: '급여' },
] as const;

const budget = (categoryId: string, budgetAmount: number, group = 'expense') => ({
  categoryId,
  group,
  budgetAmount,
});
const expense = (category: string, amount: number) => ({ type: 'expense', category, amount });

describe('getBudgetThreshold', () => {
  it('80%·100%·120%에서 단계가 바뀐다', () => {
    assert.equal(getBudgetThreshold(100, 79), 'safe');
    assert.equal(getBudgetThreshold(100, 80), 'warn80');
    assert.equal(getBudgetThreshold(100, 100), 'over100');
    assert.equal(getBudgetThreshold(100, 120), 'over120');
    assert.equal(getBudgetThreshold(0, 50), 'safe');
  });
});

describe('computeBudgetProgress', () => {
  it('범위에 예산이 없으면 null', () => {
    const args = {
      entries: [expense('식비', 1000)],
      categories: [...CATEGORIES],
      scope: 'all' as const,
    };
    assert.equal(computeBudgetProgress({ ...args, budgetItems: [] }), null);
    assert.equal(computeBudgetProgress({ ...args, budgetItems: [budget('food', 0)] }), null);
    // 수입 예산만 있으면 지출 예산 진행은 없다
    assert.equal(
      computeBudgetProgress({ ...args, budgetItems: [budget('salary', 5000, 'income')] }),
      null
    );
  });

  it('하위 카테고리의 예산과 지출을 상위에 합친다', () => {
    const result = computeBudgetProgress({
      entries: [expense('식비', 100), expense('외식', 300)],
      budgetItems: [budget('food', 500), budget('dining', 200)],
      categories: [...CATEGORIES],
      scope: 'all',
    });
    // 예산이 상위·하위 두 항목의 합이라 고칠 항목을 하나로 정할 수 없다
    assert.deepEqual(result?.rows, [
      { categoryId: 'food', name: '식비', budget: 700, spent: 400, editCategoryId: null },
    ]);
    assert.equal(result?.budget, 700);
    assert.equal(result?.spent, 400);
    assert.equal(result?.unbudgetedSpent, 0);
  });

  it('예산 없는 카테고리와 메타에 없는 카테고리 지출은 따로 센다', () => {
    const result = computeBudgetProgress({
      entries: [expense('식비', 200), expense('쇼핑', 100), expense('없어진 카테고리', 50)],
      budgetItems: [budget('food', 600), budget('shop', 0)],
      categories: [...CATEGORIES],
      scope: 'all',
    });
    assert.equal(result?.spent, 200);
    assert.equal(result?.unbudgetedSpent, 150);
    assert.deepEqual(
      result?.rows.map((r) => r.name),
      ['식비']
    );
  });

  it('수입 내역과 수입 예산은 세지 않는다', () => {
    const result = computeBudgetProgress({
      entries: [expense('식비', 200), { type: 'income', category: '급여', amount: 9000 }],
      budgetItems: [budget('food', 600), budget('salary', 9000, 'income')],
      categories: [...CATEGORIES],
      scope: 'all',
    });
    assert.equal(result?.budget, 600);
    assert.equal(result?.spent, 200);
    assert.equal(result?.unbudgetedSpent, 0);
  });

  it('고정/변동 범위는 그 구분의 카테고리만 센다', () => {
    const args = {
      entries: [expense('식비', 200), expense('월세', 1000), expense('없어진 카테고리', 50)],
      budgetItems: [budget('food', 600), budget('rent', 1000)],
      categories: [...CATEGORIES],
    };
    const fixed = computeBudgetProgress({ ...args, scope: 'fixed' });
    assert.equal(fixed?.budget, 1000);
    assert.equal(fixed?.spent, 1000);
    assert.equal(fixed?.unbudgetedSpent, 0);
    assert.equal(fixed?.variableBudget, 0);

    const variable = computeBudgetProgress({ ...args, scope: 'variable' });
    assert.equal(variable?.budget, 600);
    assert.equal(variable?.spent, 200);
    // 메타에 없는 카테고리는 변동으로 본다
    assert.equal(variable?.unbudgetedSpent, 50);

    const all = computeBudgetProgress({ ...args, scope: 'all' });
    assert.equal(all?.budget, 1600);
    assert.equal(all?.variableBudget, 600);
    assert.equal(all?.variableSpent, 200);
  });

  it('줄은 소진율이 높은 순서', () => {
    const result = computeBudgetProgress({
      entries: [expense('식비', 300), expense('쇼핑', 90), expense('월세', 1000)],
      budgetItems: [budget('food', 600), budget('shop', 100), budget('rent', 800)],
      categories: [...CATEGORIES],
      scope: 'all',
    });
    assert.deepEqual(
      result?.rows.map((r) => r.name),
      ['월세', '쇼핑', '식비']
    );
  });

  it('예산이 항목 하나에서만 나오면 그 카테고리를 고칠 대상으로 준다', () => {
    const own = computeBudgetProgress({
      entries: [],
      budgetItems: [budget('food', 600), budget('dining', 0)],
      categories: [...CATEGORIES],
      scope: 'all',
    });
    assert.equal(own?.rows[0].editCategoryId, 'food');

    // 하위에만 예산이 있으면 줄은 상위 이름이지만 고칠 항목은 하위
    const child = computeBudgetProgress({
      entries: [],
      budgetItems: [budget('dining', 200)],
      categories: [...CATEGORIES],
      scope: 'all',
    });
    assert.equal(child?.rows[0].name, '식비');
    assert.equal(child?.rows[0].editCategoryId, 'dining');
  });

  it('지워진 카테고리의 예산은 합계에 넣지 않는다', () => {
    const result = computeBudgetProgress({
      entries: [expense('식비', 100)],
      budgetItems: [budget('food', 600), budget('gone', 400)],
      categories: [...CATEGORIES],
      scope: 'all',
    });
    assert.equal(result?.budget, 600);
  });
});

describe('dailyAllowance', () => {
  it('변동 예산에서 남은 돈을 남은 일수로 나눈다', () => {
    assert.equal(dailyAllowance({ variableBudget: 600, variableSpent: 200 }, 20), 20);
    assert.equal(dailyAllowance({ variableBudget: 600, variableSpent: 200 }, 3), 133);
  });

  it('변동 예산이 없거나 남은 돈이 없으면 null', () => {
    assert.equal(dailyAllowance({ variableBudget: 0, variableSpent: 0 }, 10), null);
    assert.equal(dailyAllowance({ variableBudget: 600, variableSpent: 600 }, 10), null);
    assert.equal(dailyAllowance({ variableBudget: 600, variableSpent: 700 }, 10), null);
    assert.equal(dailyAllowance({ variableBudget: 600, variableSpent: 100 }, 0), null);
  });
});
