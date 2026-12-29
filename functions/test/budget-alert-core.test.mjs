// 예산 알림 순수 함수 단위 테스트
// (docs/pages/inner/cashbook-notifications.md 「푸시 알림 (FCM)」).
// 실행: cd functions && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  affectedScopeIds,
  budgetAlertMonthKey,
  buildBudgetAlertBody,
  computeScopeStatuses,
  decideBudgetAlerts,
  getBudgetStage,
} from '../lib/notifications/budget-alert-core.js';

const categories = [
  { id: 'food', name: '식비' },
  { id: 'dining', name: '외식', parentCategoryId: 'food' },
  { id: 'living', name: '생활' },
];
const budget = (categoryId, monthlyAmount) => ({ categoryId, group: 'expense', monthlyAmount });
// 식비 100,000 (외식은 그 안의 50,000) + 생활 100,000. 전체 예산은 항목 합계 250,000.
const items = [budget('food', 100_000), budget('dining', 50_000), budget('living', 100_000)];
const labelOf = (id) => categories.find((c) => c.id === id)?.name ?? '';

let seq = 0;
const expense = (category, amount, extra = {}) => ({
  id: `e${++seq}`,
  type: 'expense',
  category,
  amount,
  ...extra,
});

/**
 * 트리거를 흉내 낸 가계부. 내역을 추가할 때마다 실제 함수와 같은 순서로
 * (그 달 전체 내역으로 단계 계산 → 건드린 범위 → 기록과 비교 → 기록 갱신) 돌리고,
 * 그 지출로 나간 푸시(없으면 null)를 돌려준다. 삭제는 트리거가 없으므로 내역만 뺀다.
 */
function ledger(planItems = items) {
  const months = {}; // meta/budgetAlerts.months
  const entriesByMonth = {};
  const pushes = [];
  return {
    pushes,
    months,
    add(entry, monthKey = budgetAlertMonthKey(2026, 12)) {
      const entries = (entriesByMonth[monthKey] ??= []);
      entries.push(entry);
      const month = Number(monthKey.slice(5));
      const statuses = computeScopeStatuses(entries, planItems, categories, month);
      const scopeIds = affectedScopeIds(entry.category, categories);
      const { alerts, nextNotified } = decideBudgetAlerts(
        statuses,
        scopeIds,
        months[monthKey] ?? {}
      );
      if (nextNotified) months[monthKey] = { ...months[monthKey], ...nextNotified };
      const body = buildBudgetAlertBody(alerts, labelOf, 'ko');
      if (body) pushes.push(body);
      return body;
    },
    remove(entry, monthKey = budgetAlertMonthKey(2026, 12)) {
      const entries = entriesByMonth[monthKey];
      entries.splice(entries.indexOf(entry), 1);
    },
  };
}

test('getBudgetStage: 80%·100% 경계, 120%는 따로 없다', () => {
  assert.equal(getBudgetStage(100, 79), 'safe');
  assert.equal(getBudgetStage(100, 80), 'warn80');
  assert.equal(getBudgetStage(100, 99), 'warn80');
  assert.equal(getBudgetStage(100, 100), 'over100');
  assert.equal(getBudgetStage(100, 500), 'over100');
  assert.equal(getBudgetStage(0, 500), 'safe'); // 예산이 없으면 알리지 않는다
});

test('80%를 처음 넘으면 한 번 알리고, 이후 지출에는 알리지 않는다', () => {
  const l = ledger();
  assert.equal(l.add(expense('생활', 70_000)), null);
  assert.equal(l.add(expense('생활', 12_000)), '이번 달 생활 예산의 80%를 넘었어요 🟡');
  assert.equal(l.add(expense('생활', 3_000)), null);
  assert.equal(l.add(expense('생활', 4_000)), null);
  assert.equal(l.pushes.length, 1);
});

test('80% 알림 뒤 100%를 넘으면 한 번 더 알린다', () => {
  const l = ledger();
  l.add(expense('생활', 85_000));
  assert.equal(l.add(expense('생활', 20_000)), '이번 달 생활 예산을 넘었어요 🔴');
  assert.equal(l.add(expense('생활', 1_000)), null);
  assert.deepEqual(l.months['2026-12'], { living: 'over100' });
  assert.equal(l.pushes.length, 2);
});

test('80%를 건너뛰고 바로 100%를 넘으면 100% 알림만 한 번 간다', () => {
  const l = ledger();
  assert.equal(l.add(expense('생활', 110_000)), '이번 달 생활 예산을 넘었어요 🔴');
  assert.equal(l.pushes.length, 1);
});

test('120%를 넘어도 추가 알림이 없다', () => {
  const l = ledger();
  l.add(expense('생활', 105_000));
  assert.equal(l.add(expense('생활', 30_000)), null); // 135%
  assert.equal(l.add(expense('생활', 100_000)), '이번 달 전체 지출이 예산의 80%를 넘었어요 🟡');
  assert.equal(l.pushes.filter((p) => p.includes('생활')).length, 1);
});

test('자식·부모 카테고리와 전체가 동시에 걸려도 푸시는 한 건이다', () => {
  const l = ledger();
  l.add(expense('생활', 100_000)); // 생활 100% — 전체는 40%
  l.pushes.length = 0;
  // 외식 120,000: 외식 240%, 식비 120%, 전체 88% → 세 범위가 한꺼번에 걸린다
  const body = l.add(expense('외식', 120_000));
  assert.equal(body, '이번 달 외식 예산을 넘었어요 🔴 (외 2개)');
  assert.equal(l.pushes.length, 1);
  assert.deepEqual(l.months['2026-12'], {
    living: 'over100',
    dining: 'over100',
    food: 'over100',
    total: 'warn80',
  });
});

test('합친 푸시는 심한 순(단계 → 소진율)으로 맨 앞을 고른다', () => {
  const statuses = new Map([
    ['dining', { stage: 'warn80', ratio: 0.95 }],
    ['food', { stage: 'over100', ratio: 1.05 }],
    ['total', { stage: 'over100', ratio: 1.3 }],
  ]);
  const { alerts } = decideBudgetAlerts(statuses, ['dining', 'food', 'total'], {});
  assert.deepEqual(
    alerts.map((a) => a.scopeId),
    ['total', 'food', 'dining']
  );
  assert.equal(
    buildBudgetAlertBody(alerts, labelOf, 'ko'),
    '이번 달 전체 지출이 예산을 넘었어요 🔴 (외 2개)'
  );
  assert.equal(
    buildBudgetAlertBody(alerts, labelOf, 'en'),
    "This month's total spending went over budget 🔴 (+2 more)"
  );
});

test('영어 문구: 카테고리 한 건', () => {
  const alerts = [{ scopeId: 'food', stage: 'warn80', ratio: 0.8 }];
  assert.equal(
    buildBudgetAlertBody(alerts, () => 'Food', 'en'),
    'Food this month passed 80% of the budget 🟡'
  );
  assert.equal(buildBudgetAlertBody([], labelOf, 'en'), null);
});

test('이미 알린 단계에서 내역을 나눠 조각이 생겨도 알리지 않는다', () => {
  const l = ledger();
  const original = expense('식비', 90_000);
  assert.equal(l.add(original), '이번 달 식비 예산의 80%를 넘었어요 🟡');
  // 나누기: 원본을 지우고 조각을 새로 만든다. 조각마다 생성 트리거가 돈다.
  l.remove(original);
  const splitGroup = { id: 'g1', total: 90_000 };
  assert.equal(l.add(expense('식비', 85_000, { splitGroup })), null);
  assert.equal(l.add(expense('생활', 5_000, { splitGroup })), null);
  assert.equal(l.pushes.length, 1);
});

test('나눈 조각이 옮겨 간 카테고리가 처음 한도를 넘으면 그 카테고리는 알린다', () => {
  const l = ledger();
  l.add(expense('생활', 70_000));
  const original = expense('식비', 90_000);
  l.add(original);
  l.remove(original);
  assert.equal(l.add(expense('식비', 80_000)), null);
  assert.equal(l.add(expense('생활', 10_000)), '이번 달 생활 예산의 80%를 넘었어요 🟡');
});

test('지웠다 다시 넣어 단계를 다시 넘어도 같은 달에는 알리지 않는다', () => {
  const l = ledger();
  const big = expense('생활', 85_000);
  l.add(big);
  l.remove(big); // 0%로 내려감
  assert.equal(l.add(expense('생활', 85_000)), null);
  assert.equal(l.add(expense('생활', 20_000)), '이번 달 생활 예산을 넘었어요 🔴'); // 더 높은 단계는 알린다
});

test('한꺼번에 여러 건을 추가해도 단계마다 한 번만 알린다', () => {
  const l = ledger();
  for (let i = 0; i < 30; i++) l.add(expense('생활', 5_000)); // 150%까지
  assert.deepEqual(l.pushes, [
    '이번 달 생활 예산의 80%를 넘었어요 🟡',
    '이번 달 생활 예산을 넘었어요 🔴',
  ]);
});

test('이 지출과 무관한 카테고리는 한도를 넘었어도 끼우지 않는다', () => {
  const statuses = new Map([
    ['food', { stage: 'over100', ratio: 1.5 }],
    ['living', { stage: 'safe', ratio: 0.1 }],
    ['total', { stage: 'safe', ratio: 0.6 }],
  ]);
  const { alerts, nextNotified } = decideBudgetAlerts(statuses, ['living', 'total'], {});
  assert.deepEqual(alerts, []);
  assert.equal(nextNotified, null);
});

test('기록에 예전 단계 이름(over120)이 남아 있어도 깨지지 않는다', () => {
  const statuses = new Map([['food', { stage: 'warn80', ratio: 0.9 }]]);
  const { alerts } = decideBudgetAlerts(statuses, ['food'], { food: 'over120' });
  assert.equal(alerts.length, 1);
});

test('달이 바뀌면 다시 알린다', () => {
  const l = ledger();
  assert.ok(l.add(expense('생활', 90_000), '2026-12'));
  assert.equal(l.add(expense('생활', 1_000), '2026-12'), null);
  assert.equal(l.add(expense('생활', 90_000), '2027-01'), '이번 달 생활 예산의 80%를 넘었어요 🟡');
  assert.equal(l.add(expense('생활', 1_000), '2027-01'), null);
  assert.deepEqual(l.months, { '2026-12': { living: 'warn80' }, '2027-01': { living: 'warn80' } });
});

test('affectedScopeIds: 자식이면 부모도, 모르는 카테고리면 전체만', () => {
  assert.deepEqual(affectedScopeIds('외식', categories), ['dining', 'food', 'total']);
  assert.deepEqual(affectedScopeIds('식비', categories), ['food', 'total']);
  assert.deepEqual(affectedScopeIds('없는 카테고리', categories), ['total']);
});

test('budgetAlertMonthKey: 한 자리 달은 0으로 채운다', () => {
  assert.equal(budgetAlertMonthKey(2027, 1), '2027-01');
  assert.equal(budgetAlertMonthKey(2026, 12), '2026-12');
});

test('저축·투자는 예산을 넘어도 알리지 않고 전체 합계에도 넣지 않는다', () => {
  const withSaving = [
    { id: 'dividend', name: '적금', group: 'income', subGroup: 'irregular_income' },
    ...categories,
    { id: 'deposit', name: '적금', group: 'expense', subGroup: 'saving' },
  ];
  // 항목에 복사된 구분은 옛 값이어도 카테고리의 현재 구분을 따른다
  const planItems = [...items, { ...budget('deposit', 500_000), subGroup: 'fixed_expense' }];
  const statuses = computeScopeStatuses(
    [expense('적금', 1_500_000), expense('생활', 50_000)],
    planItems,
    withSaving,
    12
  );
  assert.equal(statuses.has('deposit'), false);
  assert.equal(statuses.get('total').ratio, 50_000 / 250_000);
  assert.deepEqual(affectedScopeIds('적금', withSaving), []);
});
