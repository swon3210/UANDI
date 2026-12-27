import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildForecast,
  forecastEntriesFrom,
  forecastShortcuts,
  resolveBalanceAnchor,
  splitEvenly,
  variableAverageByMonth,
  variableBudgetByMonth,
  viewForecast,
  type ForecastInput,
  type ForecastInputEntry,
} from '@/utils/forecast';

// 2026-12-21(월). 예측 기간 = 12/21 ~ 2027-12-20, 기본 날짜 = 2027-03-20
const TODAY = new Date(2026, 11, 21, 15, 30);
const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12);

const NO_VARIABLE = { byMonth: {}, basis: 'none' as const, spentThisMonth: 0 };

const entry = (
  id: string,
  date: Date,
  type: 'income' | 'expense',
  amount: number,
  category = '식비',
  description = ''
): ForecastInputEntry => ({ id, date, type, amount, category, description });

const base = (over: Partial<ForecastInput> = {}): ForecastInput => ({
  today: TODAY,
  anchor: null,
  entries: [],
  plans: [],
  occurrences: [],
  variable: NO_VARIABLE,
  ...over,
});

describe('splitEvenly', () => {
  it('내림한 몫을 나누고 나머지는 마지막 날에 더한다', () => {
    assert.deepEqual(splitEvenly(100, 3), [33, 33, 34]);
    assert.equal(
      splitEvenly(1000001, 7).reduce((s, v) => s + v, 0),
      1000001
    );
  });
  it('0일이나 0원이면 0으로 채운다', () => {
    assert.deepEqual(splitEvenly(0, 2), [0, 0]);
    assert.deepEqual(splitEvenly(100, 0), []);
  });
});

describe('buildForecast — 기간과 모드', () => {
  it('오늘부터 1년 뒤 하루 전까지 하루씩 만든다', () => {
    const f = buildForecast(base());
    assert.equal(f.days[0].key, '2026-12-21');
    assert.equal(f.days[f.days.length - 1].key, '2027-12-20');
    assert.equal(f.days.length, 365);
    assert.equal(f.mode, 'delta');
    assert.equal(f.todayBalance, 0);
  });

  it('잔액 모드: 기준점 + 기준일 다음 날 ~ 오늘의 실제 내역', () => {
    const f = buildForecast(
      base({
        anchor: { amount: 1_000_000, date: d(2026, 12, 18) },
        entries: [
          entry('a', d(2026, 12, 18), 'expense', 99_999), // 기준일 당일 → 이미 잔액에 포함
          entry('b', d(2026, 12, 19), 'expense', 30_000),
          entry('c', d(2026, 12, 21), 'income', 5_000), // 오늘
          entry('d', d(2026, 12, 24), 'expense', 70_000), // 미리 적은 내역
        ],
      })
    );
    assert.equal(f.mode, 'balance');
    assert.equal(f.todayBalance, 975_000);
    assert.equal(f.anchorAgeDays, 3);
    assert.equal(f.isStale, false);
    // 미리 적은 내역만 목록에 나온다
    assert.deepEqual(
      f.items.map((i) => [i.id, i.source]),
      [['d', 'entry']]
    );
    assert.equal(viewForecast(f).balance, 905_000);
  });

  it('기준점이 60일 넘으면 오래됐다고 표시한다', () => {
    const f = buildForecast(base({ anchor: { amount: 0, date: d(2026, 10, 21) } }));
    assert.equal(f.anchorAgeDays, 61);
    assert.equal(f.isStale, true);
  });
});

describe('buildForecast — 계획과 정기 발생', () => {
  it('계획을 그날 빼고 다가오는 돈에 넣는다', () => {
    const f = buildForecast(
      base({
        anchor: { amount: 2_000_000, date: d(2026, 12, 20) },
        plans: [
          entry('p1', d(2027, 1, 15), 'expense', 1_500_000, '여행', '제주 여행'),
          entry('p2', d(2028, 6, 1), 'expense', 9_999_999, '여행', '기간 밖'),
        ],
      })
    );
    assert.equal(f.items.length, 1);
    assert.equal(f.items[0].label, '제주 여행');
    assert.equal(f.items[0].source, 'plan');
    const jan15 = f.days.find((x) => x.key === '2027-01-15')!;
    assert.equal(jan15.outflow, 1_500_000);
    assert.equal(jan15.balance, 500_000);
    assert.equal(viewForecast(f).lowest.balance, 500_000);
    assert.equal(viewForecast(f).balance, 500_000);
  });

  it('정기 발생은 같은 달 같은 카테고리의 실제 내역·계획이 있으면 그 달만 뺀다(G1/G2)', () => {
    const occ = (date: Date) => ({
      categoryId: 'rent',
      categoryName: '월세',
      type: 'expense' as const,
      amount: 500_000,
      date,
      note: '매월 25일',
    });
    const f = buildForecast(
      base({
        entries: [entry('e', d(2026, 12, 3), 'expense', 500_000, '월세')], // 이번 달 이미 냄
        plans: [entry('p', d(2027, 2, 20), 'expense', 600_000, '월세', '월세 인상분')],
        occurrences: [occ(d(2026, 12, 25)), occ(d(2027, 1, 25)), occ(d(2027, 2, 25))],
      })
    );
    const recurrence = f.items.filter((i) => i.source === 'recurrence');
    assert.deepEqual(
      recurrence.map((i) => i.id),
      ['recurrence-rent-2027-01-25']
    );
    assert.equal(recurrence[0].note, '매월 25일');
    // 순변화: -50만(1월 정기) -60만(2월 계획)
    assert.equal(viewForecast(f).balance, -1_100_000);
  });

  it('최저점은 가장 낮은 날, 같으면 이른 날', () => {
    const f = buildForecast(
      base({
        anchor: { amount: 100_000, date: d(2026, 12, 20) },
        plans: [
          entry('out', d(2027, 1, 10), 'expense', 300_000, '기타', '큰 지출'),
          entry('in', d(2027, 1, 25), 'income', 1_000_000, '급여', '보너스'),
        ],
      })
    );
    assert.equal(viewForecast(f).lowest.balance, -200_000);
    assert.equal(viewForecast(f).lowest.date.getDate(), 10);
    assert.equal(viewForecast(f).balance, 800_000);
  });
});

describe('buildForecast — 변동 지출', () => {
  it('이번 달은 남은 예산을 내일 ~ 말일에, 다음 달부터는 그 달 날짜 수로 나눈다', () => {
    const f = buildForecast(
      base({
        horizonMonths: 3,
        variable: {
          basis: 'budget',
          spentThisMonth: 400_000,
          byMonth: {
            '2026-12': 1_000_000,
            '2027-01': 310_000,
            '2027-02': 280_000,
            '2027-03': 310_000,
          },
        },
      })
    );
    const dec = f.months[0];
    assert.equal(dec.key, '2026-12');
    assert.equal(dec.partial, 'start');
    assert.equal(dec.variable, 600_000); // 100만 - 40만
    assert.equal(f.days[0].variable, 0); // 오늘은 실제 내역으로
    assert.equal(f.days[1].variable, 60_000); // 12/22~31 열흘
    assert.equal(f.months[1].variable, 310_000);
    assert.equal(f.months[1].partial, null);
    assert.equal(f.months[2].variable, 280_000);
    // 3월은 20일까지만: 310,000 × 20/31
    assert.equal(f.months[3].partial, 'end');
    assert.equal(f.months[3].variable, 200_000);
    assert.equal(viewForecast(f).balance, -(600_000 + 310_000 + 280_000 + 200_000));
    assert.equal(f.variableBasis, 'budget');
  });

  it('이번 달 예산을 넘겼고 최근 평균을 알면 남은 날은 평균 속도로 잡는다', () => {
    const over = (byMonth: Record<string, number>, spentThisMonth: number) =>
      buildForecast(
        base({
          variable: { basis: 'budget', spentThisMonth, monthlyAverage: 930_000, byMonth },
        })
      );
    const f = over({ '2026-12': 1_000_000, '2027-01': 310_000 }, 1_000_000);
    // 930,000 × 남은 10일 / 31일
    assert.equal(f.months[0].variable, 300_000);
    assert.equal(f.months[0].variableBasis, 'average');
    assert.equal(f.months[1].variable, 310_000);
    assert.equal(f.months[1].variableBasis, 'budget');
    assert.equal(f.variableBasis, 'budget');
    // 이번 달 예산만 비어 있어도 같다
    assert.equal(over({ '2027-01': 310_000 }, 0).months[0].variable, 300_000);
    // 예산이 남았으면 남은 예산 그대로
    const left = over({ '2026-12': 1_000_000 }, 900_000);
    assert.equal(left.months[0].variable, 100_000);
    assert.equal(left.months[0].variableBasis, 'budget');
  });

  it('이번 달 예산을 이미 넘겼는데 최근 평균을 모르면 이번 달 남은 변동 지출은 0', () => {
    const f = buildForecast(
      base({
        variable: { basis: 'budget', spentThisMonth: 2_000_000, byMonth: { '2026-12': 1_000_000 } },
      })
    );
    assert.equal(f.months[0].variable, 0);
  });

  it('변동 지출은 다가오는 돈 목록에 넣지 않는다', () => {
    const f = buildForecast(
      base({ variable: { basis: 'average', spentThisMonth: 0, byMonth: { '2027-01': 310_000 } } })
    );
    assert.equal(f.items.length, 0);
    assert.equal(f.months[1].variable, 310_000);
  });
});

describe('resolveBalanceAnchor', () => {
  it('balanceAnchor가 있으면 그대로(날짜는 00:00)', () => {
    const a = resolveBalanceAnchor({ balanceAnchor: { amount: 5, date: d(2026, 12, 18) } });
    assert.equal(a?.amount, 5);
    assert.equal(a?.date.getHours(), 0);
    assert.equal(a?.date.getDate(), 18);
  });
  it('레거시 시작 잔액은 기준 날짜 하루 전 끝의 잔액으로 읽는다', () => {
    const a = resolveBalanceAnchor({ initialCash: 1_000_000, initialDate: d(2026, 12, 1) });
    assert.equal(a?.amount, 1_000_000);
    assert.equal(a?.date.getMonth(), 10);
    assert.equal(a?.date.getDate(), 30);
  });
  it('설정이 없으면 null', () => {
    assert.equal(resolveBalanceAnchor(null), null);
    assert.equal(resolveBalanceAnchor({ initialCash: 3 }), null);
  });
});

describe('forecastEntriesFrom', () => {
  it('이번 달 1일과 기준일 다음 날 중 이른 날', () => {
    assert.equal(forecastEntriesFrom(TODAY, null).getDate(), 1);
    const recent = forecastEntriesFrom(TODAY, { amount: 0, date: d(2026, 12, 18) });
    assert.equal(recent.getDate(), 1);
    const old = forecastEntriesFrom(TODAY, { amount: 0, date: d(2026, 10, 9) });
    assert.equal(old.getMonth(), 9);
    assert.equal(old.getDate(), 10);
  });
});

describe('variableBudgetByMonth', () => {
  const months = (v: number) => Array.from({ length: 12 }, () => v);
  it('변동 카테고리만 더하고, 그 해 플랜이 없으면 가장 최근 플랜의 같은 달을 쓴다', () => {
    const out = variableBudgetByMonth(
      TODAY,
      [
        {
          year: 2026,
          items: [
            { categoryId: 'food', group: 'expense', monthlyAmounts: months(300_000) },
            { categoryId: 'rent', group: 'expense', monthlyAmounts: months(500_000) }, // 정기 발생 → 제외
            { categoryId: 'salary', group: 'income', monthlyAmounts: months(3_000_000) },
          ],
        },
      ],
      new Set(['food']),
      3
    );
    assert.deepEqual(out, {
      '2026-12': 300_000,
      '2027-01': 300_000,
      '2027-02': 300_000,
      '2027-03': 300_000,
    });
  });
  it('플랜이 없으면 빈 객체', () => {
    assert.deepEqual(variableBudgetByMonth(TODAY, [], new Set()), {});
  });
});

describe('variableAverageByMonth', () => {
  it('기간의 모든 달에 같은 금액', () => {
    assert.deepEqual(
      Object.values(variableAverageByMonth(TODAY, 123_456.4, 3)),
      [123_456, 123_456, 123_456, 123_456]
    );
    assert.deepEqual(variableAverageByMonth(TODAY, 0), {});
  });
});

describe('viewForecast', () => {
  const occurrences = [
    { date: d(2027, 2, 25), id: 'feb' },
    { date: d(2027, 5, 25), id: 'may' },
  ].map(({ date, id }) => ({
    categoryId: id,
    categoryName: id,
    type: 'expense' as const,
    amount: 10_000,
    date,
    note: '',
  }));
  const f = buildForecast(
    base({
      anchor: { amount: 1_000_000, date: d(2026, 12, 21) },
      plans: [
        entry('in', d(2026, 12, 30), 'income', 200_000, '상여', '보너스'),
        entry('trip', d(2027, 2, 1), 'expense', 900_000, '여행', '여행'),
        entry('summer', d(2027, 7, 1), 'expense', 500_000, '여행', '여름휴가'),
      ],
      occurrences,
      variable: { basis: 'average', spentThisMonth: 0, byMonth: { '2027-01': 31_000 } },
    })
  );

  it('고르지 않았거나 기간 밖이면 3개월 뒤 하루 전', () => {
    for (const key of [undefined, null, '2026-12-20', '2027-12-21', 'abc']) {
      const v = viewForecast(f, key);
      assert.equal(v.key, '2027-03-20');
      assert.equal(v.isFar, false);
    }
  });

  it('오늘 잔액 + 들어올 − 나갈 − 변동 지출 = 고른 날 잔액', () => {
    for (const key of ['2026-12-21', '2027-01-15', '2027-02-01', '2027-12-20']) {
      const v = viewForecast(f, key);
      assert.equal(f.todayBalance + v.inflow - v.outflow - v.variable, v.balance);
    }
    const v = viewForecast(f, '2027-01-10');
    assert.deepEqual([v.inflow, v.outflow, v.variable], [200_000, 0, 10_000]);
  });

  it('가까운 날을 골라도 최저점은 기본 날짜까지, 먼 날을 고르면 그날까지 본다', () => {
    const near = viewForecast(f, '2026-12-25');
    assert.equal(near.balance, 1_000_000);
    assert.equal(near.lowest.balance, 1_000_000 + 200_000 - 31_000 - 900_000 - 10_000);
    const far = viewForecast(f, '2027-08-01');
    assert.equal(far.isFar, true);
    assert.equal(far.lowest.balance, near.lowest.balance - 10_000 - 500_000);
  });

  it('정기 발생은 보는 기간까지, 계획은 전부 목록에 넣는다', () => {
    const labels = (key?: string) => viewForecast(f, key).items.map((i) => i.label);
    assert.deepEqual(labels('2026-12-25'), ['보너스', '여행', 'feb', '여름휴가']);
    assert.deepEqual(labels('2027-06-01'), ['보너스', '여행', 'feb', 'may', '여름휴가']);
  });
});

describe('forecastShortcuts', () => {
  const income = (name: string, amount: number, dates: Date[]) =>
    dates.map((date) => ({
      categoryId: name,
      categoryName: name,
      type: 'income' as const,
      amount,
      date,
      note: '',
    }));

  it('이번 달 말 · 금액이 가장 큰 정기 수입 전날 · 3개월 뒤', () => {
    const f = buildForecast(
      base({
        occurrences: [
          ...income('이자', 1_000, [d(2026, 12, 24)]),
          ...income('급여', 3_000_000, [d(2026, 12, 25), d(2027, 1, 25)]),
        ],
      })
    );
    assert.deepEqual(forecastShortcuts(f), [
      { kind: 'monthEnd', key: '2026-12-31' },
      { kind: 'payday', key: '2026-12-24', name: '급여' },
      { kind: 'default', key: '2027-03-20' },
    ]);
  });

  it('급여일이 오늘·내일이면 다음 급여 전날, 말일이면 이번 달 말을 뺀다', () => {
    const f = buildForecast(
      base({
        today: d(2026, 12, 31),
        occurrences: income('급여', 3_000_000, [d(2027, 1, 1), d(2027, 2, 1)]),
      })
    );
    assert.deepEqual(
      forecastShortcuts(f).map((s) => [s.kind, s.key]),
      [
        ['payday', '2027-01-31'],
        ['default', '2027-03-30'],
      ]
    );
  });
});
