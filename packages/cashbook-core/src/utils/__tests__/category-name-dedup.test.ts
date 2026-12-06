import { describe, expect, it } from 'vitest';
import { planCategoryNameDedup, type NameDedupCategory } from '../category-name-dedup';

const cat = (over: Partial<NameDedupCategory> & { id: string }): NameDedupCategory => ({
  group: 'expense',
  subGroup: 'variable_common',
  name: '식비',
  parentCategoryId: null,
  sortOrder: 0,
  ...over,
});

describe('planCategoryNameDedup', () => {
  it('공통·각자에 같은 이름이 있으면 각자 쪽만 "개인 …"으로 바꾼다', () => {
    const updates = planCategoryNameDedup([
      cat({ id: 'common' }),
      cat({ id: 'personal', subGroup: 'variable_personal' }),
      cat({ id: 'leisure', name: '여가', sortOrder: 6 }),
      cat({ id: 'leisure-p', name: '여가', subGroup: 'variable_personal', sortOrder: 8 }),
    ]);
    expect([...updates]).toEqual([
      ['personal', '개인 식비'],
      ['leisure-p', '개인 여가'],
    ]);
  });

  it('영문 이름은 "Personal …"으로 바꾼다', () => {
    const updates = planCategoryNameDedup([
      cat({ id: 'common', name: 'Food' }),
      cat({ id: 'personal', name: 'Food', subGroup: 'variable_personal' }),
    ]);
    expect(updates.get('personal')).toBe('Personal food');
  });

  it('수입과 지출 사이의 같은 이름은 건드리지 않는다', () => {
    const updates = planCategoryNameDedup([
      cat({ id: 'a', name: '기타' }),
      cat({ id: 'b', name: '기타', group: 'income', subGroup: 'irregular_income' }),
    ]);
    expect(updates.size).toBe(0);
  });

  it('각자가 아닌 겹침은 상위·앞 순서를 지키고 나머지에 번호를 붙인다', () => {
    const updates = planCategoryNameDedup([
      cat({ id: 'child', name: '외식', parentCategoryId: 'p', sortOrder: 0 }),
      cat({ id: 'top', name: '외식', sortOrder: 5 }),
      cat({ id: 'fixed', name: '외식', subGroup: 'fixed_expense', sortOrder: 9 }),
    ]);
    expect(updates.get('top')).toBeUndefined();
    expect(new Set(updates.values())).toEqual(new Set(['외식 2', '외식 3']));
  });

  it('새 이름이 이미 쓰이고 있으면 번호를 붙여 피한다', () => {
    const updates = planCategoryNameDedup([
      cat({ id: 'common' }),
      cat({ id: 'personal', subGroup: 'variable_personal' }),
      cat({ id: 'taken', name: '개인 식비', subGroup: 'variable_personal', sortOrder: 3 }),
    ]);
    expect(updates.get('personal')).toBe('식비 3');
  });

  it('겹침이 없으면 아무것도 바꾸지 않는다 (멱등)', () => {
    expect(
      planCategoryNameDedup([
        cat({ id: 'common' }),
        cat({ id: 'personal', name: '개인 식비', subGroup: 'variable_personal' }),
      ]).size
    ).toBe(0);
  });

  it('personalOnly 면 "개인 …" 변경만 내고 번호가 붙는 겹침은 그대로 둔다', () => {
    const updates = planCategoryNameDedup(
      [
        cat({ id: 'common' }),
        cat({ id: 'personal', subGroup: 'variable_personal' }),
        cat({ id: 'wedding-a', name: '결혼', sortOrder: 1 }),
        cat({ id: 'wedding-b', name: '결혼', sortOrder: 2 }),
        // "개인 교통"이 이미 있어 번호가 붙어야 하는 각자 카테고리도 건드리지 않는다
        cat({ id: 'transit', name: '교통' }),
        cat({ id: 'transit-p', name: '교통', subGroup: 'variable_personal' }),
        cat({ id: 'transit-taken', name: '개인 교통', subGroup: 'variable_personal' }),
      ],
      { personalOnly: true }
    );
    expect([...updates]).toEqual([['personal', '개인 식비']]);
  });
});
