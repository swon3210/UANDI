import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  completedMonthCount,
  nextOccurrence,
  resolvePeriod,
  summarizeBudget,
  summarizeEntries,
  summarizeForecast,
  summarizeRecurring,
  summarizeTotals,
  type BudgetOutput,
  type EntriesOutput,
  type ForecastOutput,
  type ReadCategory,
  type ReadEntry,
  type RecurringOutput,
  type TotalsOutput,
} from '@/lib/ai/assistant-data-core';
import { assembleForecast } from '@/utils/forecast-assemble';

const TODAY = '2026-12-04';
const FORMAT = { currency: 'KRW', locale: 'ko', today: TODAY } as const;

const food: ReadCategory = {
  id: 'food',
  name: '식비',
  group: 'expense',
  subGroup: 'variable_common',
  parentCategoryId: null,
};
const cafe: ReadCategory = { ...food, id: 'cafe', name: '카페', parentCategoryId: 'food' };
const taxi: ReadCategory = { ...food, id: 'taxi', name: '교통' };
const salary: ReadCategory = {
  id: 'salary',
  name: '월급',
  group: 'income',
  subGroup: 'regular_income',
  parentCategoryId: null,
};
const CATEGORIES = [food, cafe, taxi, salary];

function entry(
  date: string,
  category: string,
  amount: number,
  description = '',
  author: ReadEntry['author'] = 'me'
): ReadEntry {
  return {
    date,
    type: category === '월급' ? 'income' : 'expense',
    category,
    amount,
    description,
    author,
  };
}

const ENTRIES = [
  entry('2026-12-01', '식비', 120000, '장보기'),
  entry('2026-12-02', '카페', 5000, '라떼', 'partner'),
  entry('2026-12-03', '교통', 70000, '택시'),
  entry('2026-12-03', '월급', 3000000),
];

describe('resolvePeriod', () => {
  it('기간을 말하지 않으면 이번 달 또는 최근 90일', () => {
    assert.deepEqual(resolvePeriod({ month: null }, TODAY, 'thisMonth'), {
      start: '2026-12-01',
      end: '2026-12-31',
      month: '2026-12',
    });
    assert.deepEqual(resolvePeriod({ month: null }, TODAY, 'recent'), {
      start: '2026-09-06',
      end: TODAY,
      month: null,
    });
  });

  it('범위가 366일을 넘으면 끝에서 366일만 남기고, 앞뒤가 바뀌면 바로잡는다', () => {
    assert.deepEqual(
      resolvePeriod(
        { month: null, startDate: '2026-12-31', endDate: '2024-01-01' },
        TODAY,
        'thisMonth'
      ),
      { start: '2025-12-31', end: '2026-12-31', month: null }
    );
  });

  it('형식이 틀린 달은 무시한다', () => {
    assert.equal(resolvePeriod({ month: '2026-13' }, TODAY, 'thisMonth').month, '2026-12');
  });
});

describe('summarizeBudget', () => {
  const items = [{ categoryId: 'food', monthlyAmounts: Array(12).fill(500000) }];

  it('카테고리를 말하면 그 달 예산·쓴 돈(하위 카테고리 포함)·남은 돈을 준다', () => {
    const { output, destination } = summarizeBudget(
      { month: null, category: '식비' },
      { categories: CATEGORIES, items, entries: ENTRIES },
      FORMAT
    );
    const budget = output as BudgetOutput;
    assert.deepEqual(budget.rows, [
      {
        category: '식비',
        group: 'expense',
        budget: '500,000원',
        spent: '125,000원',
        remaining: '375,000원',
        overBudget: false,
      },
    ]);
    assert.deepEqual(destination, { page: 'planItems', group: 'expense' });
  });

  it('예산이 없는 카테고리도 쓴 돈은 알려 준다', () => {
    const { output } = summarizeBudget(
      { month: null, category: '교통' },
      { categories: CATEGORIES, items, entries: ENTRIES },
      FORMAT
    );
    const budget = output as BudgetOutput;
    assert.equal(budget.hasBudget, false);
    assert.equal(budget.rows[0].budget, null);
    assert.equal(budget.rows[0].spent, '70,000원');
  });

  it('카테고리를 말하지 않으면 예산을 정한 것 전부와 지출 합계', () => {
    const { output } = summarizeBudget(
      { month: null, category: null },
      { categories: CATEGORIES, items, entries: ENTRIES },
      FORMAT
    );
    const budget = output as BudgetOutput;
    assert.deepEqual(
      budget.rows.map((r) => r.category),
      ['식비']
    );
    assert.equal(budget.totalExpenseBudget, '500,000원');
    assert.equal(budget.totalExpenseSpent, '195,000원');
  });

  it('없는 카테고리면 알려 준다', () => {
    const { output } = summarizeBudget(
      { month: null, category: '주식' },
      { categories: CATEGORIES, items, entries: ENTRIES },
      FORMAT
    );
    assert.equal(output.error, 'categoryNotFound');
  });
});

describe('summarizeTotals', () => {
  it('카테고리·종류로 거른 건수와 합계, 내역 화면 조건', () => {
    const { output, destination } = summarizeTotals(
      {
        month: '2026-12',
        startDate: null,
        endDate: null,
        entryType: 'expense',
        category: '식비',
        author: null,
        groupBy: null,
      },
      { categories: CATEGORIES, entries: ENTRIES, truncated: false },
      FORMAT
    );
    const totals = output as TotalsOutput;
    assert.equal(totals.count, 2);
    assert.equal(totals.expenseTotal, '125,000원');
    assert.equal(totals.incomeTotal, null);
    assert.deepEqual(destination, {
      page: 'history',
      month: '2026-12',
      type: 'expense',
      category: '식비',
    });
  });

  it('카테고리별로 묶으면 큰 것부터', () => {
    const { output } = summarizeTotals(
      {
        month: null,
        startDate: null,
        endDate: null,
        entryType: 'expense',
        category: null,
        author: null,
        groupBy: 'category',
      },
      { categories: CATEGORIES, entries: ENTRIES, truncated: false },
      FORMAT
    );
    assert.deepEqual(
      (output as TotalsOutput).groups.map((g) => g.key),
      ['식비', '교통', '카페']
    );
  });

  it('끝난 달 2개 이상이면 월평균을 함께 준다 (월 예산과 견줄 때)', () => {
    const months = [
      entry('2026-09-10', '식비', 400000),
      entry('2026-10-10', '식비', 500000),
      entry('2026-11-10', '식비', 600000),
      entry('2026-11-20', '교통', 30000),
    ];
    const { output } = summarizeTotals(
      {
        month: null,
        startDate: '2026-09-01',
        endDate: '2026-11-30',
        entryType: 'expense',
        category: null,
        author: null,
        groupBy: 'category',
      },
      { categories: CATEGORIES, entries: months, truncated: false },
      FORMAT
    );
    const result = output as TotalsOutput;
    assert.equal(result.fullMonths, 3);
    assert.equal(result.expenseMonthlyAverage, '510,000원');
    assert.equal(result.incomeMonthlyAverage, null);
    assert.deepEqual(
      result.groups.map((g) => [g.key, g.total, g.monthlyAverage]),
      [
        ['식비', '1,500,000원', '500,000원'],
        ['교통', '30,000원', '10,000원'],
      ]
    );
  });

  it('이번 달처럼 진행 중인 달이 끼거나 한 달뿐이면 월평균을 주지 않는다', () => {
    const { output } = summarizeTotals(
      {
        month: '2026-12',
        startDate: null,
        endDate: null,
        entryType: null,
        category: null,
        author: null,
        groupBy: 'category',
      },
      { categories: CATEGORIES, entries: ENTRIES, truncated: false },
      FORMAT
    );
    const result = output as TotalsOutput;
    assert.equal(result.fullMonths, null);
    assert.equal(result.expenseMonthlyAverage, null);
    assert.equal(result.groups[0].monthlyAverage, undefined);
  });
});

describe('completedMonthCount', () => {
  it('1일~말일로 끝난 달 2개 이상만 센다', () => {
    assert.equal(completedMonthCount({ start: '2026-09-01', end: '2026-11-30' }, TODAY), 3);
    assert.equal(completedMonthCount({ start: '2026-10-01', end: '2026-11-30' }, TODAY), 2);
    // 한 달뿐
    assert.equal(completedMonthCount({ start: '2026-11-01', end: '2026-11-30' }, TODAY), null);
    // 진행 중인 달까지
    assert.equal(completedMonthCount({ start: '2026-10-01', end: '2026-12-31' }, TODAY), null);
    // 달 중간에서 시작하거나 끝남
    assert.equal(completedMonthCount({ start: '2026-09-02', end: '2026-11-30' }, TODAY), null);
    assert.equal(completedMonthCount({ start: '2026-09-01', end: '2026-11-29' }, TODAY), null);
  });
});

describe('summarizeEntries', () => {
  it('최신순으로 건수만큼, 기간을 말하지 않으면 최근 90일 범위의 내역 화면', () => {
    const { output, destination } = summarizeEntries(
      {
        month: null,
        startDate: null,
        endDate: null,
        entryType: 'expense',
        category: null,
        keyword: null,
        amount: null,
        author: null,
        limit: 2,
      },
      { categories: CATEGORIES, entries: ENTRIES, truncated: false },
      FORMAT
    );
    const result = output as EntriesOutput;
    assert.equal(result.matchedCount, 3);
    assert.deepEqual(
      result.entries.map((e) => e.description),
      ['택시', '라떼']
    );
    assert.deepEqual(destination, {
      page: 'history',
      startDate: '2026-09-06',
      endDate: TODAY,
      type: 'expense',
    });
  });

  it('글자와 금액으로 거른다', () => {
    const { output } = summarizeEntries(
      {
        month: null,
        startDate: null,
        endDate: null,
        entryType: null,
        category: null,
        keyword: '라떼',
        amount: 5000,
        author: null,
        limit: null,
      },
      { categories: CATEGORIES, entries: ENTRIES, truncated: false },
      FORMAT
    );
    assert.deepEqual(
      (output as EntriesOutput).entries.map((e) => e.amount),
      ['5,000원']
    );
  });
});

describe('summarizeEntries 합계', () => {
  it('목록에 담긴 것만이 아니라 조건에 맞은 내역 전부의 지출·수입 합계를 준다', () => {
    const { output } = summarizeEntries(
      {
        month: '2026-12',
        startDate: null,
        endDate: null,
        entryType: null,
        category: null,
        keyword: null,
        amount: null,
        author: null,
        limit: 1,
      },
      { categories: CATEGORIES, entries: ENTRIES, truncated: false },
      FORMAT
    );
    const result = output as EntriesOutput;
    assert.equal(result.entries.length, 1);
    assert.equal(result.matchedCount, ENTRIES.length);
    const expense = ENTRIES.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0);
    const income = ENTRIES.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0);
    assert.equal(result.expenseTotal, `${expense.toLocaleString('ko-KR')}원`);
    assert.equal(result.incomeTotal, `${income.toLocaleString('ko-KR')}원`);
  });
});

describe('내역 목록과 자세히 보기 조건', () => {
  it('읽은 내역을 최소 단위 금액으로 목록에 싣고, 글자·작성자 조건을 자세히 보기에 넘긴다', () => {
    const { destination, list } = summarizeEntries(
      {
        month: null,
        startDate: null,
        endDate: null,
        entryType: null,
        category: null,
        keyword: '라떼',
        amount: null,
        author: 'partner',
        limit: null,
      },
      { categories: CATEGORIES, entries: ENTRIES, truncated: false },
      FORMAT
    );
    assert.deepEqual(list, {
      matchedCount: 1,
      entries: [
        {
          date: '2026-12-02',
          type: 'expense',
          category: '카페',
          description: '라떼',
          amount: 5000,
          author: 'partner',
        },
      ],
    });
    assert.equal(destination.page === 'history' && destination.keyword, '라떼');
    assert.equal(destination.page === 'history' && destination.author, 'partner');
  });
});

describe('작성자 조건', () => {
  it('상대방이 적은 것만 거르고, 내역마다 누가 적었는지 싣는다', () => {
    const { output } = summarizeEntries(
      {
        month: null,
        startDate: null,
        endDate: null,
        entryType: null,
        category: null,
        keyword: null,
        amount: null,
        author: 'partner',
        limit: null,
      },
      { categories: CATEGORIES, entries: ENTRIES, truncated: false },
      FORMAT
    );
    assert.deepEqual(
      (output as EntriesOutput).entries.map((e) => [e.description, e.author]),
      [['라떼', 'partner']]
    );
  });

  it('합계도 작성자로 거른다', () => {
    const { output } = summarizeTotals(
      {
        month: null,
        startDate: null,
        endDate: null,
        entryType: 'expense',
        category: null,
        author: 'me',
        groupBy: null,
      },
      { categories: CATEGORIES, entries: ENTRIES, truncated: false },
      FORMAT
    );
    assert.equal((output as TotalsOutput).expenseTotal, '190,000원');
  });
});

describe('summarizeRecurring', () => {
  const rent: ReadCategory = {
    id: 'rent',
    name: '월세',
    group: 'expense',
    subGroup: 'fixed_expense',
    parentCategoryId: null,
    recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 25, expectedAmount: 800000 },
  };
  const phone: ReadCategory = {
    ...rent,
    id: 'phone',
    name: '통신비',
    recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 2, expectedAmount: 50000 },
  };
  const netflix: ReadCategory = {
    ...rent,
    id: 'netflix',
    name: '넷플릭스',
    recurrence: { enabled: false, kind: 'dayOfMonth', dayOfMonth: 10, expectedAmount: 17000 },
  };

  it('켜 둔 것만 다음 발생일 순으로, 이번 달에 남은 것을 합친다', () => {
    const { output, destination } = summarizeRecurring(
      { group: null },
      { categories: [rent, phone, netflix] },
      FORMAT
    );
    const result = output as RecurringOutput;
    assert.deepEqual(
      result.items.map((i) => [i.category, i.schedule, i.expectedAmount, i.nextDate]),
      [
        ['월세', '매월 25일', '800,000원', '2026-12-25'],
        ['통신비', '매월 2일', '50,000원', '2027-01-02'],
      ]
    );
    assert.deepEqual(result.remainingThisMonth, {
      count: 1,
      expectedExpense: '800,000원',
      expectedIncome: '0원',
    });
    assert.deepEqual(destination, { page: 'cashflow' });
  });

  it('다음 달 한 달 동안의 발생과 합계를 준다 — 이번 달에 이미 지난 것도 매달이면 다음 달에 든다', () => {
    const insurance: ReadCategory = {
      ...rent,
      id: 'insurance',
      name: '보험',
      // 격월(12월·2월…) — 1월엔 없다
      recurrence: {
        enabled: true,
        kind: 'dayOfMonth',
        dayOfMonth: 15,
        intervalMonths: 2,
        anchorMonth: '2026-12',
        expectedAmount: 100000,
      },
    };
    const { output } = summarizeRecurring(
      { group: null },
      { categories: [rent, phone, insurance] },
      FORMAT
    );
    const result = output as RecurringOutput;
    assert.deepEqual(
      result.items.map((i) => [i.category, i.nextMonthDate]),
      [
        ['보험', null],
        ['월세', '2027-01-25'],
        ['통신비', '2027-01-02'],
      ]
    );
    assert.deepEqual(result.nextMonth, {
      month: '2027-01',
      count: 2,
      expectedExpense: '850,000원',
      expectedIncome: '0원',
    });
  });

  it('en이면 사람이 읽는 주기 대신 값만 준다', () => {
    const { output } = summarizeRecurring(
      { group: null },
      { categories: [rent] },
      { ...FORMAT, locale: 'en' }
    );
    const item = (output as RecurringOutput).items[0];
    assert.equal(item.schedule, undefined);
    assert.equal(item.dayOfMonth, 25);
    assert.equal(item.expectedAmount, '₩800,000');
  });
});

describe('nextOccurrence', () => {
  it('격월이면 건너뛰는 달을 넘긴다', () => {
    assert.equal(
      nextOccurrence(
        {
          enabled: true,
          kind: 'dayOfMonth',
          dayOfMonth: 10,
          intervalMonths: 2,
          anchorMonth: '2026-11',
        },
        TODAY
      ),
      '2027-01-10'
    );
  });
});

describe('summarizeForecast', () => {
  // 오늘(12/4) 잔액 1,000,000원, 12/14에 여행 300,000원 계획
  const day = (date: string) => new Date(`${date}T00:00:00`);
  const forecast = (anchor: boolean) =>
    assembleForecast({
      today: day(TODAY),
      anchor: anchor ? { amount: 1_000_000, date: day(TODAY) } : null,
      entries: [],
      plans: [
        {
          id: 'trip',
          type: 'expense',
          amount: 300_000,
          category: '여행',
          description: '제주 여행',
          date: day('2026-12-14'),
        },
      ],
      categories: [],
      budgetPlans: [],
      pastEntries: [],
    });

  it('3개월 뒤·최저점·다가오는 돈을 서식 입힌 금액으로 준다', () => {
    const { output, destination } = summarizeForecast(
      { date: null, month: null },
      forecast(true),
      FORMAT
    );
    const out = output as ForecastOutput;
    assert.equal(out.mode, 'balance');
    assert.equal(out.todayBalance, '1,000,000원');
    assert.equal(out.horizonEnd, '2027-12-03');
    assert.deepEqual(out.end, { date: '2027-03-03', balance: '700,000원' });
    assert.deepEqual(out.lowest, { date: '2026-12-14', balance: '700,000원', belowZero: false });
    assert.deepEqual(out.upcoming[0], {
      date: '2026-12-14',
      label: '제주 여행',
      type: 'expense',
      amount: '300,000원',
      source: 'plan',
    });
    assert.equal(out.at, undefined);
    assert.deepEqual(destination, { page: 'cashflow' });
  });

  it('물은 날·달 말의 잔액을 at으로 준다(기간 끝을 넘는 달 말은 기간 끝으로)', () => {
    const at = (args: { date: string | null; month: string | null }) =>
      (summarizeForecast(args, forecast(true), FORMAT).output as ForecastOutput).at;
    assert.deepEqual(at({ date: '2026-12-10', month: null }), {
      date: '2026-12-10',
      balance: '1,000,000원',
    });
    assert.deepEqual(at({ date: null, month: '2026-12' }), {
      date: '2026-12-31',
      balance: '700,000원',
    });
    assert.deepEqual(at({ date: null, month: '2027-12' }), {
      date: '2027-12-03',
      balance: '700,000원',
    });
  });

  it('3개월 넘은 날을 물으면 끝과 달별 요약을 그날까지 늘린다', () => {
    const of = (date: string | null) =>
      summarizeForecast({ date, month: null }, forecast(true), FORMAT).output as ForecastOutput;
    assert.equal(of(null).months.at(-1)?.month, '2027-03');
    const far = of('2027-08-10');
    assert.deepEqual(far.at, { date: '2027-08-10', balance: '700,000원' });
    assert.equal(far.end.date, '2027-08-10');
    assert.equal(far.months.at(-1)?.month, '2027-08');
  });

  it('기간 밖을 물으면 outOfRange', () => {
    const out = summarizeForecast({ date: '2028-01-01', month: null }, forecast(true), FORMAT)
      .output as ForecastOutput;
    assert.equal(out.error, 'outOfRange');
    assert.equal(out.at, undefined);
  });

  it('잔액을 맞추지 않았으면 change 모드로 늘고 준 양을 준다', () => {
    const out = summarizeForecast({ date: null, month: null }, forecast(false), FORMAT)
      .output as ForecastOutput;
    assert.equal(out.mode, 'change');
    assert.equal(out.todayBalance, null);
    assert.equal(out.end.balance, '-300,000원');
    assert.equal(out.lowest.belowZero, false);
  });
});

describe('저축·투자는 지출 합계에 넣지 않는다', () => {
  const deposit: ReadCategory = { ...food, id: 'deposit', name: '적금', subGroup: 'saving' };
  const data = {
    categories: [...CATEGORIES, deposit],
    entries: [
      entry('2026-12-02', '월급', 5_000_000),
      entry('2026-12-02', '식비', 100_000),
      entry('2026-12-03', '적금', 1_500_000),
    ],
    truncated: false,
  };
  const totalsArgs = {
    month: '2026-12',
    startDate: null,
    endDate: null,
    entryType: null,
    category: null,
    author: null,
    groupBy: 'category' as const,
  };

  it('read_totals: 건수·묶음에서 빼고 savingTotal로 준다', () => {
    const totals = summarizeTotals({ ...totalsArgs, entryType: 'expense' }, data, FORMAT)
      .output as TotalsOutput;
    assert.equal(totals.count, 1);
    assert.equal(totals.expenseTotal, '100,000원');
    assert.equal(totals.savingTotal, '1,500,000원');
    assert.deepEqual(
      totals.groups.map((g) => g.key),
      ['식비']
    );
  });

  it('read_totals: 저축·투자 카테고리를 콕 집어 물으면 그 내역으로 센다', () => {
    const totals = summarizeTotals({ ...totalsArgs, category: '적금' }, data, FORMAT)
      .output as TotalsOutput;
    assert.equal(totals.count, 1);
    assert.equal(totals.expenseTotal, null);
    assert.equal(totals.savingTotal, '1,500,000원');
  });

  it('read_budget: 예산과 쓴 돈 양쪽에서 빼고, 예산보다 많이 모아도 초과가 아니다', () => {
    const budget = summarizeBudget(
      { month: '2026-12', category: null },
      {
        ...data,
        items: [
          { categoryId: 'food', monthlyAmounts: Array(12).fill(500_000) },
          { categoryId: 'deposit', monthlyAmounts: Array(12).fill(1_000_000) },
        ],
      },
      FORMAT
    ).output as BudgetOutput;
    assert.equal(budget.totalExpenseBudget, '500,000원');
    assert.equal(budget.totalExpenseSpent, '100,000원');
    assert.equal(budget.savingBudgetTotal, '1,000,000원');
    assert.equal(budget.savingTotal, '1,500,000원');
    assert.equal(budget.rows.find((r) => r.category === '적금')?.overBudget, false);
  });

  it('read_entries: 목록에는 남기고 합계만 나눈다', () => {
    const entries = summarizeEntries(
      {
        month: '2026-12',
        startDate: null,
        endDate: null,
        entryType: 'expense',
        category: null,
        keyword: null,
        amount: null,
        author: null,
        limit: null,
      },
      data,
      FORMAT
    ).output as EntriesOutput;
    assert.equal(entries.matchedCount, 2);
    assert.equal(entries.expenseTotal, '100,000원');
    assert.equal(entries.savingTotal, '1,500,000원');
  });
});
