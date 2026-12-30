import dayjs, { type Dayjs } from 'dayjs';
import { DEFAULT_MONTH_START, monthPeriodOf, type MonthRule } from '@uandi/cashbook-core';

/**
 * 지금 보고 있는 커플의 한 달 시작일 규칙 (docs/pages/inner/cashbook-month-start-day.md).
 * `MonthStartScope` 가 렌더 전에 맞춘다. 통화(`@/lib/currency`)와 같은 방식이며, 기간을 계산하는
 * 순수 유틸(`@/utils/date`, `@/lib/cashbook-routes`)만 이 모듈을 읽는다.
 */
export const DEFAULT_MONTH_RULE: MonthRule = { ...DEFAULT_MONTH_START, useKoreanHolidays: false };

let activeMonthRule: MonthRule = DEFAULT_MONTH_RULE;

export function getActiveMonthRule(): MonthRule {
  return activeMonthRule;
}

export function setActiveMonthRule(rule: MonthRule) {
  activeMonthRule = rule;
}

/**
 * 날짜가 든 기간의 월간 커서(그 기간 이름 달의 1일). 생략하면 오늘.
 * 시작일이 1일이 아니면 날짜의 연·월과 다를 수 있어, "이번 달"은 `dayjs()` 대신 이 함수로 구한다.
 */
export function monthCursorOf(date: Date = new Date()): Dayjs {
  const { year, month } = monthPeriodOf(date, activeMonthRule);
  return dayjs(new Date(year, month, 1));
}
