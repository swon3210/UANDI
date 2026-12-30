import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_STORED_AI_PREFERENCES } from '@/lib/ai/preferences';
import {
  applyAiSettingChanges,
  budgetProgress,
  currentMonthlyBudget,
  findCategoryByName,
  nextBudgetCategory,
  planAiSettingChanges,
  categoryMoveBlock,
  planCategoryUpdate,
  toAssistantCategories,
} from '@/lib/assistant/plan';
import type { CashbookCategory } from '@/types';

function category(
  id: string,
  name: string,
  subGroup: CashbookCategory['subGroup'],
  extra: Partial<CashbookCategory> = {}
): CashbookCategory {
  return {
    id,
    coupleId: 'couple',
    group: subGroup.endsWith('income') ? 'income' : 'expense',
    subGroup,
    name,
    icon: 'fork_knife',
    color: '#000000',
    isDefault: false,
    sortOrder: 0,
    parentCategoryId: null,
    description: '',
    examples: [],
    createdAt: null as unknown as CashbookCategory['createdAt'],
    ...extra,
  };
}

const CATEGORIES = [
  category('salary', '월급', 'regular_income'),
  category('rent', '월세', 'fixed_expense'),
  category('food-common', '식비', 'variable_common'),
  category('food-personal', '식비', 'variable_personal'),
  category('cafe', '카페', 'variable_common', { parentCategoryId: 'food-common' }),
];

const PREFS = DEFAULT_STORED_AI_PREFERENCES;

describe('findCategoryByName', () => {
  it('같은 이름이 여러 구분에 있으면 구분으로 고른다', () => {
    assert.equal(findCategoryByName(CATEGORIES, '식비', 'variable_personal')?.id, 'food-personal');
    assert.equal(findCategoryByName(CATEGORIES, '식비', 'variable_common')?.id, 'food-common');
  });

  it('구분이 없거나 맞는 구분이 없으면 목록에서 먼저 나오는 것을 쓴다', () => {
    assert.equal(findCategoryByName(CATEGORIES, '식비')?.id, 'food-common');
    assert.equal(findCategoryByName(CATEGORIES, ' 식비 ', 'fixed_expense')?.id, 'food-common');
  });

  it('없는 이름은 null', () => {
    assert.equal(findCategoryByName(CATEGORIES, '없는것'), null);
  });
});

describe('toAssistantCategories', () => {
  it('상위 카테고리는 이름으로 싣고, 빈 설명·예시는 뺀다', () => {
    const result = toAssistantCategories(CATEGORIES);
    const cafe = result.find((c) => c.name === '카페');
    assert.equal(cafe?.parentName, '식비');
    assert.equal('description' in cafe!, false);
    assert.equal(result.find((c) => c.name === '월급')?.parentName, null);
  });
});

describe('planCategoryUpdate', () => {
  const base = {
    type: 'updateCategory' as const,
    target: '식비',
    targetSubGroup: null,
    name: null,
    description: null,
    icon: null,
    examples: null,
    subGroup: null,
  };

  it('지금 값과 다른 항목만 변경으로 잡는다', () => {
    const { update, changes } = planCategoryUpdate(CATEGORIES[2], {
      ...base,
      name: '식비',
      description: '밥값',
      icon: 'fork_knife',
      examples: ['점심', '저녁'],
    });
    assert.deepEqual(update, { description: '밥값', examples: ['점심', '저녁'] });
    assert.deepEqual(
      changes.map((c) => c.field),
      ['description', 'examples']
    );
  });

  it('바뀌는 것이 없으면 빈 목록', () => {
    assert.deepEqual(planCategoryUpdate(CATEGORIES[2], { ...base, name: '식비' }).changes, []);
  });

  it('구분을 옮기고, 정기 발생을 둘 수 없는 구분이면 함께 끈다', () => {
    const rent: CashbookCategory = { ...CATEGORIES[2], subGroup: 'fixed_expense' };
    const saving = planCategoryUpdate(rent, { ...base, subGroup: 'saving' });
    assert.deepEqual(saving.update, { subGroup: 'saving' });
    assert.deepEqual(saving.changes, [
      { field: 'subGroup', before: 'fixed_expense', after: 'saving' },
    ]);
    assert.deepEqual(planCategoryUpdate(rent, { ...base, subGroup: 'variable_personal' }).update, {
      subGroup: 'variable_personal',
      recurrence: null,
    });
    assert.deepEqual(planCategoryUpdate(rent, { ...base, subGroup: 'fixed_expense' }).changes, []);
  });
});

describe('categoryMoveBlock', () => {
  const parent = CATEGORIES.find((c) => c.name === '식비')!;
  const child = CATEGORIES.find((c) => c.name === '카페')!;

  it('같은 수입/지출 안의 상위 카테고리만 옮길 수 있다', () => {
    assert.equal(categoryMoveBlock(parent, 'saving'), null);
    assert.equal(categoryMoveBlock(parent, 'regular_income'), 'otherGroup');
    assert.equal(categoryMoveBlock(child, 'saving'), 'child');
  });

  it('구분을 말하지 않았거나 이미 그 구분이면 막지 않는다', () => {
    assert.equal(categoryMoveBlock(child, null), null);
    assert.equal(categoryMoveBlock(child, child.subGroup), null);
  });
});

describe('planAiSettingChanges', () => {
  it('분류 규칙은 늘 적용되므로 맞춤 설정이 꺼져 있어도 켜기를 넣지 않는다', () => {
    const planned = planAiSettingChanges(PREFS, [
      { kind: 'addCategoryRule', match: '스타벅스', category: '카페' },
    ]);
    assert.deepEqual(planned, [{ kind: 'addCategoryRule', match: '스타벅스', category: '카페' }]);
  });

  it('이미 그렇게 되어 있는 변경은 뺀다', () => {
    const prefs = {
      ...PREFS,
      parseEntries: {
        enabled: true,
        categoryRules: [{ match: '스타벅스', category: '카페' }],
        transferKeywords: ['이체'],
      },
    };
    const planned = planAiSettingChanges(prefs, [
      { kind: 'addCategoryRule', match: '스타벅스', category: '카페' },
      { kind: 'addTransferKeyword', keyword: '이체' },
      { kind: 'removeTransferKeyword', keyword: '없는말' },
      { kind: 'setOption', section: 'analyzeSpending', field: 'tone', value: 'friendly' },
    ]);
    assert.deepEqual(planned, []);
  });

  it('지우는 규칙은 지금 저장된 카테고리로 보여 준다', () => {
    const prefs = {
      ...PREFS,
      parseEntries: {
        enabled: true,
        categoryRules: [{ match: '스타벅스', category: '카페' }],
        transferKeywords: [],
      },
    };
    assert.deepEqual(
      planAiSettingChanges(prefs, [
        { kind: 'removeCategoryRule', match: '스타벅스', category: '아무거나' },
      ]),
      [{ kind: 'removeCategoryRule', match: '스타벅스', category: '카페' }]
    );
  });

  it('옵션만 바꿔도 그 섹션이 꺼져 있으면 켠다. 끄는 변경에는 켜기를 붙이지 않는다', () => {
    const tone = planAiSettingChanges(PREFS, [
      { kind: 'setOption', section: 'analyzeSpending', field: 'tone', value: 'strict' },
    ]);
    assert.equal(tone.length, 2);
    assert.equal(tone[0].kind === 'setOption' && tone[0].field, 'enabled');

    const enabled = { ...PREFS, analyzeSpending: { ...PREFS.analyzeSpending, enabled: true } };
    assert.deepEqual(
      planAiSettingChanges(enabled, [
        { kind: 'setOption', section: 'analyzeSpending', field: 'enabled', value: 'false' },
      ]),
      [
        {
          kind: 'setOption',
          section: 'analyzeSpending',
          field: 'enabled',
          before: 'true',
          after: 'false',
        },
      ]
    );
  });
});

describe('applyAiSettingChanges', () => {
  it('계획한 변경을 적용하고 원본은 건드리지 않는다', () => {
    const planned = planAiSettingChanges(PREFS, [
      { kind: 'addCategoryRule', match: '스타벅스', category: '카페' },
      { kind: 'addTransferKeyword', keyword: '모임통장' },
      { kind: 'setOption', section: 'analyzeSpending', field: 'tone', value: 'strict' },
    ]);
    const next = applyAiSettingChanges(PREFS, planned);
    assert.deepEqual(next.parseEntries.categoryRules, [{ match: '스타벅스', category: '카페' }]);
    assert.deepEqual(next.parseEntries.transferKeywords, ['모임통장']);
    assert.equal(next.analyzeSpending.enabled, true);
    assert.equal(next.analyzeSpending.tone, 'strict');
    assert.deepEqual(PREFS.parseEntries.categoryRules, []);
    assert.equal(PREFS.parseEntries.enabled, false);
  });

  it('같은 글자의 규칙은 새 카테고리로 바꾼다', () => {
    const prefs = {
      ...PREFS,
      parseEntries: {
        enabled: true,
        categoryRules: [{ match: '스타벅스', category: '식비' }],
        transferKeywords: [],
      },
    };
    const next = applyAiSettingChanges(prefs, [
      { kind: 'addCategoryRule', match: '스타벅스', category: '카페' },
    ]);
    assert.deepEqual(next.parseEntries.categoryRules, [{ match: '스타벅스', category: '카페' }]);
  });
});

describe('예산 순서', () => {
  const items = [{ categoryId: 'rent', annualAmount: 6_000_000 }];

  it('지출 카테고리만, 아직 예산이 없는 것부터 차례로 묻는다', () => {
    assert.equal(nextBudgetCategory(CATEGORIES, [])?.id, 'rent');
    assert.equal(nextBudgetCategory(CATEGORIES, items)?.id, 'food-common');
    assert.equal(nextBudgetCategory(CATEGORIES, items, 'food-common')?.id, 'food-personal');
    assert.equal(nextBudgetCategory(CATEGORIES, items, 'cafe'), null);
  });

  it('0원으로 둔 항목은 아직 정하지 않은 것으로 본다', () => {
    const zero = [{ categoryId: 'rent', annualAmount: 0 }];
    assert.equal(nextBudgetCategory(CATEGORIES, zero)?.id, 'rent');
    assert.equal(currentMonthlyBudget(zero, 'rent'), null);
  });

  it('진행 상황과 지금 월 예산', () => {
    assert.deepEqual(budgetProgress(CATEGORIES, items), { done: 1, total: 4 });
    assert.equal(currentMonthlyBudget(items, 'rent'), 500_000);
    assert.equal(currentMonthlyBudget(items, 'cafe'), null);
  });
});
