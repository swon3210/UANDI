import dayjs, { type Dayjs } from 'dayjs';
import { KR_HOLIDAYS } from '../constants/kr-holidays';

/**
 * 한 달 시작일 — 월급일처럼 정한 날부터 다음 시작일 전날까지를 "한 달"로 묶는다.
 * 명세: docs/pages/inner/cashbook-month-start-day.md
 *
 * 기간은 { year, month }(month 0-based)로 가리키고 시작과 끝만 규칙에 따라 달라진다.
 * Cloud Functions 의 `month-period-core.ts` 와 판정이 같아야 한다 — 두 쪽 테스트가
 * `__tests__/month-period.cases.json` 을 함께 읽는다.
 */

/** 커플 문서에 저장하는 설정 (couples/{id}.monthStart) */
export type MonthStart = {
  /** 1~28 또는 말일 */
  day: number | 'last';
  /** 쉬는 날이면 직전 평일로 앞당긴다 */
  shiftToBusinessDay: boolean;
};

/** 기간 계산에 쓰는 규칙. 공휴일은 KRW 가계부에서만 본다 */
export type MonthRule = MonthStart & { useKoreanHolidays: boolean };

export type MonthPeriod = { year: number; month: number };

export const DEFAULT_MONTH_START: MonthStart = { day: 1, shiftToBusinessDay: false };

export const MAX_MONTH_START_DAY = 28;

/** 시작일이 이 날 이후면 날짜가 더 많이 드는 다음 달 이름을 쓴다 */
const NEXT_MONTH_NAME_FROM = 16;

/** 저장된 값을 읽는다. 없거나 형식이 틀리면 기본값(1일, 보정 없음) */
export function parseMonthStart(value: unknown): MonthStart {
  if (typeof value !== 'object' || value === null) return DEFAULT_MONTH_START;
  const { day, shiftToBusinessDay } = value as Record<string, unknown>;
  const validDay =
    day === 'last' ||
    (typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= MAX_MONTH_START_DAY);
  if (!validDay) return DEFAULT_MONTH_START;
  return { day: day as MonthStart['day'], shiftToBusinessDay: shiftToBusinessDay === true };
}

/** 달력의 달(1일~말일)과 똑같은 설정인가 */
export function isCalendarMonthStart({ day, shiftToBusinessDay }: MonthStart): boolean {
  return day === 1 && !shiftToBusinessDay;
}

function isDayOff(date: Dayjs, rule: MonthRule): boolean {
  const weekday = date.day();
  if (weekday === 0 || weekday === 6) return true;
  return rule.useKoreanHolidays && KR_HOLIDAYS.has(date.format('YYYY-MM-DD'));
}

function periodStart(year: number, month: number, rule: MonthRule): Dayjs {
  const { day } = rule;
  const startsInPrevMonth = day === 'last' || day >= NEXT_MONTH_NAME_FROM;
  const startMonth = startsInPrevMonth ? month - 1 : month;
  let start = dayjs(
    day === 'last' ? new Date(year, startMonth + 1, 0) : new Date(year, startMonth, day)
  );
  if (rule.shiftToBusinessDay) {
    while (isDayOff(start, rule)) start = start.subtract(1, 'day');
  }
  return start;
}

/** 그 달 기간의 [시작일 00:00, 끝일 23:59:59.999]. 끝은 다음 기간 시작일의 전날이라 빈 날이 없다 */
export function monthPeriodRange(
  { year, month }: MonthPeriod,
  rule: MonthRule
): { start: Date; end: Date } {
  return {
    start: periodStart(year, month, rule).toDate(),
    end: periodStart(year, month + 1, rule)
      .subtract(1, 'day')
      .endOf('day')
      .toDate(),
  };
}

/** 날짜가 든 기간. 답은 달력의 달에서 앞뒤 한 달 안에 있다 */
export function monthPeriodOf(date: Date, rule: MonthRule): MonthPeriod {
  const calendarMonth = date.getMonth();
  // 뒤에서부터 보며 이미 시작한 첫 기간을 고른다
  let month = calendarMonth + 1;
  while (month > calendarMonth - 1 && periodStart(date.getFullYear(), month, rule).isAfter(date)) {
    month -= 1;
  }
  const named = new Date(date.getFullYear(), month, 1);
  return { year: named.getFullYear(), month: named.getMonth() };
}
