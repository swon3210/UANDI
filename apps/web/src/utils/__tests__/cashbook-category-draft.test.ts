import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CashbookCategory } from '@/types';
import {
  buildNewCategory,
  categoryDraftSchema,
  findCategoryNameConflict,
  placeNewCategory,
} from '@/utils/cashbook-category-draft';

function category(
  id: string,
  name: string,
  subGroup: CashbookCategory['subGroup'],
  parentCategoryId: string | null = null
): CashbookCategory {
  return {
    id,
    name,
    subGroup,
    group: subGroup.endsWith('income') ? 'income' : 'expense',
    parentCategoryId,
  } as unknown as CashbookCategory;
}

const categories = [
  category('food', '식비', 'variable_common'),
  category('food-personal', '식비', 'variable_personal'),
  category('eat-out', '외식', 'variable_common', 'food'),
  category('salary', '정기급여', 'regular_income'),
];

const draft = {
  name: '반려동물',
  subGroup: 'variable_common' as const,
  parentCategoryId: null,
  icon: 'paw_print',
  color: '#5B8DEF',
  description: '',
  examples: [],
};

describe('placeNewCategory', () => {
  it('부모가 없으면 구분에서 수입/지출을 정하고 그 그룹의 부모들 맨 뒤에 둔다', () => {
    const placed = placeNewCategory(categories, {
      subGroup: 'fixed_expense',
      parentCategoryId: null,
    });
    assert.deepEqual(placed, {
      ok: true,
      placement: {
        group: 'expense',
        subGroup: 'fixed_expense',
        parentCategoryId: null,
        sortOrder: 2,
      },
    });
  });

  it('부모가 있으면 부모의 구분을 따르고 형제들 맨 뒤에 둔다', () => {
    const placed = placeNewCategory(categories, {
      subGroup: 'fixed_expense', // 무시된다
      parentCategoryId: 'food',
    });
    assert.deepEqual(placed, {
      ok: true,
      placement: {
        group: 'expense',
        subGroup: 'variable_common',
        parentCategoryId: 'food',
        sortOrder: 1,
      },
    });
  });

  it('없는 부모·자식 아래에는 만들 수 없다', () => {
    assert.deepEqual(
      placeNewCategory(categories, { subGroup: 'variable_common', parentCategoryId: 'nope' }),
      { ok: false, error: 'PARENT_NOT_FOUND' }
    );
    assert.deepEqual(
      placeNewCategory(categories, { subGroup: 'variable_common', parentCategoryId: 'eat-out' }),
      { ok: false, error: 'PARENT_IS_CHILD' }
    );
  });
});

describe('findCategoryNameConflict', () => {
  const parentSpot = { group: 'expense' as const, parentCategoryId: null };

  it('부모끼리는 같은 구분 안에서만 겹친다', () => {
    assert.equal(
      findCategoryNameConflict(categories, {
        name: '식비',
        subGroup: 'variable_common',
        ...parentSpot,
      })?.id,
      'food'
    );
    assert.equal(
      findCategoryNameConflict(categories, {
        name: '식비',
        subGroup: 'fixed_expense',
        ...parentSpot,
      }),
      null
    );
  });

  it('자식끼리는 같은 부모 안에서만 겹친다', () => {
    const child = { name: '외식', group: 'expense' as const, subGroup: 'variable_common' as const };
    assert.equal(
      findCategoryNameConflict(categories, { ...child, parentCategoryId: 'food' })?.id,
      'eat-out'
    );
    assert.equal(
      findCategoryNameConflict(categories, { ...child, parentCategoryId: 'food-personal' }),
      null
    );
  });

  it('수정 중인 자신은 제외한다', () => {
    assert.equal(
      findCategoryNameConflict(
        categories,
        { name: '식비', subGroup: 'variable_common', ...parentSpot },
        'food'
      ),
      null
    );
  });
});

describe('categoryDraftSchema / buildNewCategory', () => {
  it('검증된 초안으로 저장 데이터를 만든다', () => {
    const built = buildNewCategory(categories, categoryDraftSchema.parse(draft));
    assert.ok(built.ok);
    assert.deepEqual(built.data, {
      group: 'expense',
      subGroup: 'variable_common',
      parentCategoryId: null,
      sortOrder: 2,
      name: '반려동물',
      icon: 'paw_print',
      color: '#5B8DEF',
      isDefault: false,
      description: '',
      examples: [],
    });
  });

  it('같은 자리에 같은 이름이 있으면 거절한다', () => {
    assert.deepEqual(buildNewCategory(categories, { ...draft, name: '식비' }), {
      ok: false,
      error: 'DUPLICATE_NAME',
    });
  });

  it('형식이 틀린 초안은 스키마가 거절한다', () => {
    assert.equal(categoryDraftSchema.safeParse({ ...draft, name: ' ' }).success, false);
    assert.equal(categoryDraftSchema.safeParse({ ...draft, subGroup: 'savings' }).success, false);
    assert.equal(
      categoryDraftSchema.safeParse({ ...draft, examples: Array(9).fill('예시') }).success,
      false
    );
  });
});
