import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyPlanChanges,
  isSamePlan,
  matchPlans,
  resolvePlanCategory,
} from '@/lib/assistant/forecast-plan';

const CATEGORIES = [
  { name: '상여', group: 'income' },
  { name: '부업', group: 'income' },
  { name: '여행', group: 'expense' },
  { name: '주거', group: 'expense' },
];

const day = (date: string) => new Date(`${date}T00:00:00`);

describe('matchPlans', () => {
  const plans = [
    { id: 'a', description: '제주 여행', date: day('2027-01-05') },
    { id: 'b', description: '부산 여행', date: day('2027-02-01') },
    { id: 'c', description: '보너스', date: day('2027-01-10') },
  ];

  it('공백·대소문자를 무시하고 설명에 이름이 든 계획을 찾는다', () => {
    assert.deepEqual(
      matchPlans(plans, { name: '제주여행', date: null }).map((p) => p.id),
      ['a']
    );
    assert.deepEqual(
      matchPlans(plans, { name: '여행', date: null }).map((p) => p.id),
      ['a', 'b']
    );
  });

  it('날짜를 말했으면 그 날짜만', () => {
    assert.deepEqual(
      matchPlans(plans, { name: '여행', date: '2027-02-01' }).map((p) => p.id),
      ['b']
    );
  });
});

describe('resolvePlanCategory', () => {
  it('같은 구분에서 이름이 같은 것, 없으면 그 구분의 첫 카테고리', () => {
    assert.equal(resolvePlanCategory(CATEGORIES, 'expense', '주거'), '주거');
    assert.equal(resolvePlanCategory(CATEGORIES, 'expense', '상여'), '여행');
    assert.equal(resolvePlanCategory(CATEGORIES, 'income', null), '상여');
  });

  it('그 구분에 카테고리가 없으면 null', () => {
    assert.equal(resolvePlanCategory([{ name: '여행', group: 'expense' }], 'income', null), null);
  });
});

describe('applyPlanChanges', () => {
  const current = {
    name: '제주 여행',
    type: 'expense' as const,
    amount: 300000,
    date: '2027-01-05',
    category: '여행',
  };
  const none = { name: null, type: null, amount: null, date: null, category: null };

  it('말한 값만 바꾼다', () => {
    assert.deepEqual(applyPlanChanges(current, { ...none, amount: 500000 }, CATEGORIES), {
      ...current,
      amount: 500000,
    });
  });

  it('구분이 바뀌어 지금 카테고리가 맞지 않으면 새 구분의 첫 카테고리', () => {
    assert.equal(
      applyPlanChanges(current, { ...none, type: 'income' }, CATEGORIES)?.category,
      '상여'
    );
  });

  it('같은 값이면 isSamePlan', () => {
    const next = applyPlanChanges(current, { ...none, amount: 300000 }, CATEGORIES)!;
    assert.ok(isSamePlan(current, next));
  });
});
