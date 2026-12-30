import dayjs, { type Dayjs } from 'dayjs';
import 'dayjs/locale/ko';
import relativeTime from 'dayjs/plugin/relativeTime';
import type { Timestamp } from 'firebase/firestore';
import { isCalendarMonthStart, monthPeriodRange } from '@uandi/cashbook-core';
import type { PeriodSelection } from '@/hooks/useCashbook';
import { getActiveLocale, type Locale } from '@/lib/locale';
import { getActiveMonthRule, monthCursorOf } from '@/lib/month-start';

// 초기 전역 로케일. 클라이언트에서는 LocaleSync 가 현재 표시 언어로 다시 맞춘다.
dayjs.locale('ko');
dayjs.extend(relativeTime);

/** 표시 언어별 날짜 포맷. 새 포맷이 필요하면 여기에 ko/en 을 함께 추가한다(하드코딩 금지). */
const DATE_FORMATS = {
  ko: {
    full: 'YYYY년 M월 D일',
    monthYear: 'YYYY년 M월',
    monthDay: 'M월 D일',
    monthShort: 'M월',
    monthDayWeekday: 'M월 D일 (ddd)',
    monthDayWeekdayShort: 'M월 D일 (dd)',
    monthDayTime: 'M월 D일 HH:mm',
    dotDate: 'YYYY.M.D',
    year: 'YYYY년',
    shortDate: 'YYYY. M. D.',
    monthDayNumeric: 'M.D',
    calendarDay: 'M/D',
  },
  en: {
    full: 'MMM D, YYYY',
    monthYear: 'MMM YYYY',
    monthDay: 'MMM D',
    monthShort: 'MMM',
    monthDayWeekday: 'MMM D (ddd)',
    monthDayWeekdayShort: 'MMM D (dd)',
    monthDayTime: 'MMM D HH:mm',
    dotDate: 'M/D/YYYY',
    year: 'YYYY',
    shortDate: 'M/D/YYYY',
    monthDayNumeric: 'M/D',
    calendarDay: 'M/D',
  },
} satisfies Record<Locale, Record<string, string>>;

type DateFormatKey = keyof (typeof DATE_FORMATS)['ko'];

/** 현재 표시 언어의 dayjs 포맷 문자열 */
export function dateFormat(key: DateFormatKey): string {
  return DATE_FORMATS[getActiveLocale()][key];
}

export function formatRelativeTime(date: Date | Timestamp | null | undefined): string {
  if (!date) return '';
  const d = 'toDate' in date ? date.toDate() : date;
  return dayjs(d).fromNow();
}

export function formatDate(date: Date | Timestamp): string {
  const d = 'toDate' in date ? date.toDate() : date;
  return dayjs(d).format(dateFormat('full'));
}

export function formatMonthYear(date: Date): string {
  return dayjs(date).format(dateFormat('monthYear'));
}

export function formatDay(date: Date | Timestamp): string {
  const d = 'toDate' in date ? date.toDate() : date;
  return dayjs(d).format(dateFormat('monthDay'));
}

export type PeriodKind = 'monthly' | 'yearly';

const UNIT_BY_PERIOD: Record<PeriodKind, 'month' | 'year'> = {
  monthly: 'month',
  yearly: 'year',
};

/** 기간의 시작과 끝. 월간은 커플이 정한 한 달 시작일을 따르고, 연간은 1월 1일~12월 31일이다 */
export function getPeriodRange(kind: PeriodKind, cursor: Dayjs): { start: Date; end: Date } {
  if (kind === 'monthly') {
    return monthPeriodRange({ year: cursor.year(), month: cursor.month() }, getActiveMonthRule());
  }
  return { start: cursor.startOf('year').toDate(), end: cursor.endOf('year').toDate() };
}

/** 달 이름 옆에 붙일 날짜 범위("12.24 ~ 1.24"). 1일~말일이면 이름만으로 충분해 undefined */
export function getMonthRangeLabel({ start, end }: { start: Date; end: Date }): string | undefined {
  if (isCalendarMonthStart(getActiveMonthRule())) return undefined;
  const format = dateFormat('monthDayNumeric');
  return `${dayjs(start).format(format)} ~ ${dayjs(end).format(format)}`;
}

export function getPeriodLabel(kind: PeriodKind, cursor: Dayjs): string {
  if (kind === 'monthly') {
    return cursor.format(dateFormat('monthYear'));
  }
  return cursor.format(dateFormat('year'));
}

/** 오늘이 든 기간의 커서 */
export function currentCursor(kind: PeriodKind): Dayjs {
  return kind === 'monthly' ? monthCursorOf() : dayjs().startOf('year');
}

export function isCurrentPeriod(kind: PeriodKind, cursor: Dayjs): boolean {
  return cursor.isSame(currentCursor(kind), UNIT_BY_PERIOD[kind]);
}

/** 아직 시작하지 않은 기간인가 */
export function isFuturePeriod(kind: PeriodKind, cursor: Dayjs): boolean {
  return cursor.isAfter(currentCursor(kind), UNIT_BY_PERIOD[kind]);
}

export function shiftPeriod(kind: PeriodKind, cursor: Dayjs, delta: number): Dayjs {
  return cursor.add(delta, UNIT_BY_PERIOD[kind]);
}

/** 커서를 기간 이름의 첫날로 맞춘다. 임의의 날짜가 든 달을 구할 때는 `monthCursorOf`를 쓴다 */
export function normalizeCursor(kind: PeriodKind, cursor: Dayjs): Dayjs {
  return cursor.startOf(UNIT_BY_PERIOD[kind]);
}

export type CashbookPeriodResult = {
  start: Date;
  end: Date;
  label: string;
  /** 한 달 시작일이 1일이 아닐 때 달 이름과 함께 보여 줄 날짜 범위 */
  rangeLabel?: string;
};

/**
 * 가계부 기간 필터 선택값(프리셋/커스텀)을 조회용 날짜 범위 + 라벨로 해석한다.
 * `now`는 호출부에서 useMemo로 고정해 queryKey 안정성을 확보할 것.
 */
export function resolvePeriod(
  selection: PeriodSelection,
  now: Dayjs = dayjs()
): CashbookPeriodResult {
  switch (selection.mode) {
    case 'month': {
      const m = dayjs(new Date(selection.year, selection.month, 1));
      const range = getPeriodRange('monthly', m);
      return {
        ...range,
        label: m.format(dateFormat('monthYear')),
        rangeLabel: getMonthRangeLabel(range),
      };
    }
    case 'last3Months': {
      const last = monthCursorOf(now.toDate());
      const first = last.subtract(2, 'month');
      const range = {
        start: getPeriodRange('monthly', first).start,
        end: getPeriodRange('monthly', last).end,
      };
      return {
        ...range,
        label: `${first.format(dateFormat('monthYear'))} ~ ${last.format(dateFormat('monthYear'))}`,
        rangeLabel: getMonthRangeLabel(range),
      };
    }
    case 'thisYear': {
      return {
        start: now.startOf('year').toDate(),
        end: now.endOf('year').toDate(),
        label: now.format(dateFormat('year')),
      };
    }
    case 'custom': {
      let start = dayjs(selection.start);
      let end = dayjs(selection.end);
      if (end.isBefore(start)) {
        [start, end] = [end, start]; // 방어: 뒤집힌 범위 swap
      }
      start = start.startOf('day');
      end = end.endOf('day');
      return {
        start: start.toDate(),
        end: end.toDate(),
        label: `${start.format(dateFormat('shortDate'))} ~ ${end.format(dateFormat('shortDate'))}`,
      };
    }
  }
}
