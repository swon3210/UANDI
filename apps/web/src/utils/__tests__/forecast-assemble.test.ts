import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assembleForecast, needsPastEntries, type ForecastRaw } from '@/utils/forecast-assemble';

const TODAY = new Date(2026, 11, 21, 9);
const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12);

const spend = (amount: number, date: Date, category = '식비') => ({
  id: `${category}-${date.getTime()}`,
  type: 'expense' as const,
  amount,
  category,
  description: '',
  date,
});

const raw = (over: Partial<ForecastRaw> = {}): ForecastRaw => ({
  today: TODAY,
  anchor: null,
  entries: [],
  plans: [],
  categories: [{ id: 'food', name: '식비', group: 'expense', recurrence: undefined }],
  budgetPlans: [
    {
      year: 2026,
      items: [
        {
          categoryId: 'food',
          group: 'expense',
          monthlyAmounts: Array.from({ length: 12 }, () => 310_000),
        },
      ],
    },
  ],
  pastEntries: null,
  ...over,
});

describe('needsPastEntries', () => {
  it('예산이 남았으면 읽지 않고, 다 썼거나 예산이 없으면 읽는다', () => {
    assert.equal(needsPastEntries(raw({ entries: [spend(300_000, d(2026, 12, 5))] })), false);
    assert.equal(needsPastEntries(raw({ entries: [spend(310_000, d(2026, 12, 5))] })), true);
    assert.equal(needsPastEntries(raw({ budgetPlans: [] })), true);
  });

  it('말일이면 남은 날이 없으니 예산을 다 썼어도 읽지 않는다', () => {
    const lastDay = d(2026, 12, 31);
    assert.equal(
      needsPastEntries(raw({ today: lastDay, entries: [spend(400_000, d(2026, 12, 5))] })),
      false
    );
  });
});

describe('assembleForecast — 이번 달 예산을 다 썼을 때', () => {
  it('남은 날은 지난 3개월 월평균 속도로, 다음 달부터는 예산으로 잡는다', () => {
    const f = assembleForecast(
      raw({
        entries: [spend(500_000, d(2026, 12, 5))],
        pastEntries: [spend(930_000, d(2026, 10, 3)), spend(1_860_000, d(2026, 11, 3))],
      })
    );
    assert.equal(f.months[0].variable, 300_000); // 월평균 93만 × 10/31
    assert.equal(f.months[0].variableBasis, 'average');
    assert.equal(f.months[1].variable, 310_000);
    assert.equal(f.months[1].variableBasis, 'budget');
  });
});
