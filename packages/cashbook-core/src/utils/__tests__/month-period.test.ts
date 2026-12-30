import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MONTH_START,
  isCalendarMonthStart,
  monthPeriodOf,
  monthPeriodRange,
  parseMonthStart,
  type MonthRule,
} from '../month-period';
import cases from './month-period.cases.json';

const key = (date: Date) => dayjs(date).format('YYYY-MM-DD');
const DAYS: MonthRule['day'][] = [...Array.from({ length: 28 }, (_, i) => i + 1), 'last'];

describe('month-period — Functions 와 함께 쓰는 기대값', () => {
  it.each(cases)('$name', (c) => {
    const rule: MonthRule = {
      day: c.day as MonthRule['day'],
      shiftToBusinessDay: c.shift,
      useKoreanHolidays: c.holidays,
    };
    const period = { year: c.year, month: c.month - 1 };
    expect(monthPeriodOf(new Date(`${c.date}T00:00:00`), rule)).toEqual(period);
    expect(monthPeriodOf(new Date(`${c.date}T23:59:59`), rule)).toEqual(period);
    const range = monthPeriodRange(period, rule);
    expect([key(range.start), key(range.end)]).toEqual([c.start, c.end]);
  });
});

describe('month-period — 모든 설정에서 지켜야 하는 것', () => {
  it('기간이 빈틈없이 이어지고, 기간의 첫날과 끝날은 그 기간으로 되돌아온다', () => {
    for (const day of DAYS) {
      for (const [shiftToBusinessDay, useKoreanHolidays] of [
        [false, false],
        [true, false],
        [true, true],
      ]) {
        const rule = { day, shiftToBusinessDay, useKoreanHolidays };
        for (let i = 0; i < 12 * 9; i += 1) {
          const period = { year: 2019 + Math.floor(i / 12), month: i % 12 };
          const { start, end } = monthPeriodRange(period, rule);
          const next = monthPeriodRange({ year: period.year, month: period.month + 1 }, rule);
          expect(end.getTime() + 1).toBe(next.start.getTime());
          expect(monthPeriodOf(start, rule)).toEqual(period);
          expect(monthPeriodOf(end, rule)).toEqual(period);
        }
      }
    }
  });

  it('1일·보정 없음은 달력의 1일~말일이다', () => {
    const rule = { ...DEFAULT_MONTH_START, useKoreanHolidays: true };
    for (let i = 0; i < 24; i += 1) {
      const first = dayjs(new Date(2026, i, 1));
      const range = monthPeriodRange({ year: first.year(), month: first.month() }, rule);
      expect(range.start).toEqual(first.startOf('month').toDate());
      expect(range.end).toEqual(first.endOf('month').toDate());
    }
  });
});

describe('parseMonthStart', () => {
  it.each([undefined, null, 25, {}, { day: 0 }, { day: 29 }, { day: 2.5 }, { day: '25' }])(
    '%j 는 기본값으로 본다',
    (value) => {
      expect(parseMonthStart(value)).toEqual(DEFAULT_MONTH_START);
    }
  );

  it('맞는 값은 그대로 읽고, 보정 값이 없으면 꺼짐으로 본다', () => {
    expect(parseMonthStart({ day: 25 })).toEqual({ day: 25, shiftToBusinessDay: false });
    expect(parseMonthStart({ day: 'last', shiftToBusinessDay: true })).toEqual({
      day: 'last',
      shiftToBusinessDay: true,
    });
  });

  it('1일이라도 보정을 켜면 달력의 달과 다르다', () => {
    expect(isCalendarMonthStart({ day: 1, shiftToBusinessDay: false })).toBe(true);
    expect(isCalendarMonthStart({ day: 1, shiftToBusinessDay: true })).toBe(false);
  });
});
