'use client';

import { useMemo } from 'react';
import dayjs from 'dayjs';
import { toCalendarWeeks, type CalendarDay } from '@/utils/cashbook-calendar';
import { CashbookCalendarDay } from './CashbookCalendarDay';

type CashbookCalendarProps = {
  /** 구간의 모든 날짜(buildCalendarDays 결과). 달의 1일~말일이 아니어도 된다. */
  days: CalendarDay[];
  selectedKey: string | null;
  todayKey: string;
  onSelect: (key: string) => void;
};

/** 2023-01-01 은 일요일 — 요일 머리글(일~토)을 현재 로케일로 뽑는 기준 주 */
const WEEKDAY_DATES = [1, 2, 3, 4, 5, 6, 7].map((day) => new Date(2023, 0, day));

/** 내역 달력 보기의 날짜 격자(일요일 시작 7열). 명세: docs/pages/inner/cashbook-calendar.md */
export function CashbookCalendar({ days, selectedKey, todayKey, onSelect }: CashbookCalendarProps) {
  const weeks = useMemo(() => toCalendarWeeks(days), [days]);
  // 두 달에 걸친 기간이면 첫 칸과 매월 1일에 달을 함께 적어 달이 바뀌는 곳을 알 수 있게 한다
  const spansMonths =
    days.length > 0 && days[0].date.getMonth() !== days[days.length - 1].date.getMonth();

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
                  isSelected={day.key === selectedKey}
                  showMonth={spansMonths && (day === days[0] || day.date.getDate() === 1)}
                  onSelect={onSelect}
                />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
