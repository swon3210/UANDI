import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CashbookCategory, CategorySubGroup } from '@/types';
import { categoryEditImpact } from '../category-edit-impact';

const category = (
  name: string,
  subGroup: CategorySubGroup,
  over: Partial<CashbookCategory> = {}
): CashbookCategory =>
  ({
    id: name,
    group: 'expense',
    subGroup,
    name,
    parentCategoryId: null,
    ...over,
  }) as CashbookCategory;

const monthly = { enabled: true, kind: 'dayOfMonth', dayOfMonth: 25 } as const;
const NOTHING = {
  renamed: false,
  renamedFromSaving: false,
  spendingTotal: null,
  movedChildNames: [],
  clearsRecurrence: false,
};

describe('categoryEditImpact', () => {
  it('이름과 구분이 그대로면 달라지는 것이 없다(앞뒤 공백·빈 이름도 바꾼 것이 아니다)', () => {
    const food = category('식비', 'variable_common', { recurrence: monthly });
    const children = [category('외식', 'variable_common')];
    for (const name of ['식비', ' 식비 ', '', '  ']) {
      const next = { name, subGroup: 'variable_common' } as const;
      assert.deepEqual(categoryEditImpact(food, children, next), NOTHING);
    }
  });

  it('저축·투자의 이름을 바꾸면 지난 내역이 지출로 잡힌다', () => {
    const next = { name: '새 이름', subGroup: 'saving' } as const;
    assert.deepEqual(categoryEditImpact(category('적금', 'saving'), [], next), {
      ...NOTHING,
      renamed: true,
      renamedFromSaving: true,
    });
  });

  it('저축·투자로 옮기면 합계에서 빠지고, 다른 구분으로 옮기면 들어간다', () => {
    const total = (from: CategorySubGroup, to: CategorySubGroup) =>
      categoryEditImpact(category('적금', from), [], { name: '적금', subGroup: to }).spendingTotal;
    assert.equal(total('fixed_expense', 'saving'), 'out');
    assert.equal(total('saving', 'fixed_expense'), 'in');
    assert.equal(total('fixed_expense', 'variable_common'), null);
  });

  it('이름까지 바꾸면 지난 내역은 옛 이름에 남으므로 합계 안내를 하지 않는다', () => {
    const next = { name: '청년 적금', subGroup: 'saving' } as const;
    const impact = categoryEditImpact(category('적금', 'fixed_expense'), [], next);
    assert.deepEqual(impact, { ...NOTHING, renamed: true });
  });

  it('구분을 옮기면 하위도 따라가고, 둘 수 없는 구분이면 하위의 정기 발생까지 꺼진다', () => {
    const parent = category('모으기', 'fixed_expense');
    const child = category('청약', 'fixed_expense', { recurrence: monthly });
    const move = (subGroup: CategorySubGroup) =>
      categoryEditImpact(parent, [child], { name: '모으기', subGroup });
    assert.deepEqual(move('saving'), {
      ...NOTHING,
      spendingTotal: 'out',
      movedChildNames: ['청약'],
    });
    assert.deepEqual(move('variable_common'), {
      ...NOTHING,
      movedChildNames: ['청약'],
      clearsRecurrence: true,
    });
  });

  it('꺼 둔 정기 발생은 안내하지 않는다', () => {
    const rent = category('월세', 'fixed_expense', { recurrence: { ...monthly, enabled: false } });
    const next = { name: '월세', subGroup: 'variable_common' } as const;
    assert.equal(categoryEditImpact(rent, [], next).clearsRecurrence, false);
  });
});
