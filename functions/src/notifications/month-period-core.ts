/**
 * 한 달 시작일 규칙에 따른 기간 계산 — 의존성 없는 순수 함수.
 *
 * Cloud Functions는 cashbook-core를 import할 수 없어 같은 로직을 plain Date로 다시 구현한다
 * (모든 계산은 UTC 캘린더 기준, 실제 시각은 Asia/Seoul 날짜로 옮긴 뒤 넘긴다).
 * `packages/cashbook-core/src/utils/month-period.ts`와 판정이 같아야 하며, 두 쪽 테스트가
 * 같은 기대값 파일(month-period.cases.json)을 읽는다.
 * 명세: docs/pages/inner/cashbook-month-start-day.md
 */
import { KR_HOLIDAYS } from './kr-holidays';
import { addDays, seoulMidnightToUtc, seoulToday, utcDate } from './recurrence-core';

export type MonthRule = {
  /** 1~28 또는 말일 */
  day: number | 'last';
  /** 쉬는 날이면 직전 평일로 앞당긴다 */
  shiftToBusinessDay: boolean;
  /** 공휴일은 KRW 가계부에서만 본다 */
  useKoreanHolidays: boolean;
};

const MAX_DAY = 28;
/** 시작일이 이 날 이후면 날짜가 더 많이 드는 다음 달 이름을 쓴다 */
const NEXT_MONTH_NAME_FROM = 16;

/** 커플 문서에서 규칙을 읽는다. 설정이 없거나 형식이 틀리면 달력의 달(1일~말일) */
export function monthRuleOf(couple: { monthStart?: unknown; currency?: unknown }): MonthRule {
  const useKoreanHolidays = couple.currency === undefined || couple.currency === 'KRW';
  const raw = (couple.monthStart ?? {}) as Record<string, unknown>;
  const { day } = raw;
  const validDay =
    day === 'last' ||
    (typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= MAX_DAY);
  if (!validDay) return { day: 1, shiftToBusinessDay: false, useKoreanHolidays };
  return {
    day: day as MonthRule['day'],
    shiftToBusinessDay: raw.shiftToBusinessDay === true,
    useKoreanHolidays,
  };
}

function isDayOff(date: Date, rule: MonthRule): boolean {
  const weekday = date.getUTCDay();
  if (weekday === 0 || weekday === 6) return true;
  return rule.useKoreanHolidays && KR_HOLIDAYS.has(date.toISOString().slice(0, 10));
}

/** 그 달 기간의 시작일(UTC 자정으로 표현한 캘린더 날짜). month0 은 12 이상이어도 된다 */
function periodStart(year: number, month0: number, rule: MonthRule): Date {
  const { day } = rule;
  const startsInPrevMonth = day === 'last' || day >= NEXT_MONTH_NAME_FROM;
  const startMonth = startsInPrevMonth ? month0 - 1 : month0;
  let start = day === 'last' ? utcDate(year, startMonth + 1, 0) : utcDate(year, startMonth, day);
  if (rule.shiftToBusinessDay) {
    while (isDayOff(start, rule)) start = addDays(start, -1);
  }
  return start;
}

/**
 * 실제 시각 → 그 시각이 든 기간의 연·월(1~12)과 조회 구간 [start, end) (실제 시각).
 * 앱이 내역 날짜를 한국 시간 자정으로 저장하므로 서버 시간대(UTC)가 아니라 Asia/Seoul 달력으로 읽는다.
 */
export function seoulMonthPeriodOf(
  instant: Date,
  rule: MonthRule
): { year: number; month: number; start: Date; end: Date } {
  const date = seoulToday(instant);
  const year = date.getUTCFullYear();
  const calendarMonth = date.getUTCMonth();
  let month0 = calendarMonth + 1;
  while (month0 > calendarMonth - 1 && periodStart(year, month0, rule) > date) month0 -= 1;
  const named = utcDate(year, month0, 1);
  return {
    year: named.getUTCFullYear(),
    month: named.getUTCMonth() + 1,
    start: seoulMidnightToUtc(periodStart(year, month0, rule)),
    end: seoulMidnightToUtc(periodStart(year, month0 + 1, rule)),
  };
}
