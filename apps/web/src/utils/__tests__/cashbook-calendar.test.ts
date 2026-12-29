import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Timestamp } from 'firebase/firestore';
import type { CashbookEntry } from '@/types';
import {
  buildCalendarDays,
  defaultSelectedDayKey,
  toCalendarWeeks,
} from '@/utils/cashbook-calendar';

const entry = (date: Date, type: 'income' | 'expense', amount: number): CashbookEntry =>
  ({
    id: `${date.getTime()}-${amount}`,
    type,
    amount,
    date: Timestamp.fromDate(date),
  }) as CashbookEntry;

// 2026년 8월: 1일이 토요일, 31일
const START = new Date(2026, 7, 1);
const END = new Date(2026, 7, 31, 23, 59, 59);

describe('buildCalendarDays', () => {
  it('구간의 모든 날을 만들고 날짜별로 지출·수입을 따로 더한다', () => {
    const days = buildCalendarDays(
      START,
      END,
      [
        entry(new Date(2026, 7, 3, 9), 'expense', 12000),
        entry(new Date(2026, 7, 3, 21), 'expense', 33000),
        entry(new Date(2026, 7, 3, 12), 'income', 3000000),
        // 구간 밖 내역은 버린다
        entry(new Date(2026, 8, 1, 12), 'expense', 999),
      ],
      new Map()
    );
    assert.equal(days.length, 31);
    const third = days[2];
    assert.equal(third.key, '2026-08-03');
    assert.equal(third.expense, 45000);
    assert.equal(third.income, 3000000);
    assert.equal(third.entries.length, 3);
    assert.equal(
      days.reduce((sum, d) => sum + d.expense, 0),
      45000
    );
  });

  it('저축·투자 내역은 지출이 아니라 모은 돈으로 더한다', () => {
    const saving = entry(new Date(2026, 7, 3, 10), 'expense', 500000);
    const days = buildCalendarDays(
      START,
      END,
      [entry(new Date(2026, 7, 3, 9), 'expense', 12000), saving],
      new Map(),
      (e) => e === saving
    );
    assert.equal(days[2].expense, 12000);
    assert.equal(days[2].saving, 500000);
    assert.equal(days[2].entries.length, 2);
  });

  it('예정 프롬프트는 날짜에 붙이되 합계에는 넣지 않는다', () => {
    const prompt = { id: 'p1', amount: 500000 } as never;
    const days = buildCalendarDays(START, END, [], new Map([['2026-08-25', [prompt]]]));
    const day = days.find((d) => d.key === '2026-08-25');
    assert.equal(day?.promptViews.length, 1);
    assert.equal(day?.expense, 0);
  });

  it('달 경계에 걸친 구간(월급일 기준)도 만든다', () => {
    const days = buildCalendarDays(new Date(2026, 7, 25), new Date(2026, 8, 24), [], new Map());
    assert.equal(days[0].key, '2026-08-25');
    assert.equal(days.at(-1)?.key, '2026-09-24');
    assert.equal(days.length, 31);
  });
});

describe('toCalendarWeeks', () => {
  it('일요일 시작 7열로 자르고 앞뒤를 빈 칸으로 채운다', () => {
    const weeks = toCalendarWeeks(buildCalendarDays(START, END, [], new Map()));
    assert.equal(weeks.length, 6);
    assert.ok(weeks.every((w) => w.length === 7));
    // 1일이 토요일 → 첫 주는 앞 6칸이 비어 있다
    assert.deepEqual(
      weeks[0].map((d) => d?.key ?? null),
      [null, null, null, null, null, null, '2026-08-01']
    );
    assert.equal(weeks[5][1]?.key, '2026-08-31');
    assert.equal(weeks[5][2], null);
  });
});

describe('defaultSelectedDayKey', () => {
  const days = buildCalendarDays(
    START,
    END,
    [entry(new Date(2026, 7, 5, 12), 'expense', 1), entry(new Date(2026, 7, 20, 12), 'expense', 1)],
    new Map()
  );

  it('구간에 오늘이 있으면 오늘', () => {
    assert.equal(defaultSelectedDayKey(days, '2026-08-10'), '2026-08-10');
  });

  it('오늘이 없으면 내역이 있는 가장 늦은 날, 내역도 없으면 선택 없음', () => {
    assert.equal(defaultSelectedDayKey(days, '2026-12-07'), '2026-08-20');
    const empty = buildCalendarDays(START, END, [], new Map());
    assert.equal(defaultSelectedDayKey(empty, '2026-12-07'), null);
  });
});
