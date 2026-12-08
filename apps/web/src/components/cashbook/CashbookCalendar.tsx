'use client';

import { useMemo } from 'react';
import dayjs from 'dayjs';
import { toCalendarWeeks, type CalendarDay } from '@/utils/cashbook-calendar';
import { CashbookCalendarDay } from './CashbookCalendarDay';

type CashbookCalendarProps = {
  /** 구간의 모든 날짜(buildCalendarDays 결과). 달의 1일~말일이 아니어도 된다. */
  days: CalendarDay[];
  todayKey: string;
  /** 날짜 칸을 누르면 그 날짜('YYYY-MM-DD')로 내역 추가를 연다 */
  onDayClick: (key: string) => void;
};

/** 2023-01-01 은 일요일 — 요일 머리글(일~토)을 현재 로케일로 뽑는 기준 주 */
const WEEKDAY_DATES = [1, 2, 3, 4, 5, 6, 7].map((day) => new Date(2023, 0, day));

/** 내역 달력 보기의 날짜 격자(일요일 시작 7열). 명세: docs/pages/inner/cashbook-calendar.md */
export function CashbookCalendar({ days, todayKey, onDayClick }: CashbookCalendarProps) {
  const weeks = useMemo(() => toCalendarWeeks(days), [days]);

  return (
    <div
      data-testid="cashbook-calendar"
      role="grid"
      className="rounded-xl border border-border bg-card p-1.5"
    >
      <div role="row" className="grid grid-cols-7">
        {WEEKDAY_DATES.map((weekday) => (
          <span
            key={weekday.getDay()}
            role="columnheader"
            className="py-1 text-center text-[11px] font-medium text-muted-foreground"
          >
            {dayjs(weekday).format('dd')}
          </span>
        ))}
      </div>
      {weeks.map((week, index) => (
        <div key={week.find(Boolean)?.key ?? index} role="row" className="grid grid-cols-7">
          {week.map((day, column) => (
            <div key={day?.key ?? `blank-${column}`} role="gridcell" className="min-w-0 p-0.5">
              {day && (
                <CashbookCalendarDay
                  day={day}
                  isToday={day.key === todayKey}
                  onClick={onDayClick}
                />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
