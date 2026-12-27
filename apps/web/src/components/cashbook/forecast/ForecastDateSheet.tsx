'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, SheetContent, SheetDescription, SheetHeader, SheetTitle, cn } from '@uandi/ui';
import { toCalendarWeeks } from '@/utils/cashbook-calendar';
import { formatCurrency } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import { forecastShortcuts, type Forecast, type ForecastDay } from '@/utils/forecast';
import { ForecastHeadline } from './ForecastHeadline';

type ForecastDateSheetProps = {
  forecast: Forecast;
  /** 시트를 열 때 고른 날 'YYYY-MM-DD' */
  initialKey: string;
  /** 날짜를 누를 때마다. 시트를 닫지 않아도 결론 카드가 같이 바뀐다 */
  onSelect: (key: string) => void;
  /** 시트를 닫는 일은 넘긴 쪽(페이지)이 한다 */
  onDone: () => void;
};

type Cell = { key: string; date: Date; day: ForecastDay | null };

const DAY_KEY = 'YYYY-MM-DD';
const MONTH_KEY = 'YYYY-MM';
/** 달마다 줄 수가 달라 시트 높이가 흔들리면 달을 넘기는 버튼이 손가락 밑에서 움직인다 — 늘 6줄을 잡아 둔다 */
const WEEK_ROWS = 6;
/** 2023-01-01은 일요일 — 요일 머리글(일~토)을 현재 로케일로 뽑는 기준 주 */
const WEEKDAY_DATES = [1, 2, 3, 4, 5, 6, 7].map((day) => new Date(2023, 0, day));

/**
 * 날짜 고르기 시트 내용 — 날짜를 누르면 그날 잔액을 바로 보여 준다.
 * 명세: docs/pages/inner/cashbook-forecast.md 「날짜 고르기」
 */
export function ForecastDateSheet({
  forecast,
  initialKey,
  onSelect,
  onDone,
}: ForecastDateSheetProps) {
  const t = useTranslations('cashbook.forecast.date');
  const [selectedKey, setSelectedKey] = useState(initialKey);
  const [monthKey, setMonthKey] = useState(initialKey.slice(0, 7));

  const daysByKey = useMemo(
    () => new Map(forecast.days.map((d) => [d.key, d] as const)),
    [forecast.days]
  );
  const shortcuts = useMemo(() => forecastShortcuts(forecast), [forecast]);

  const todayKey = forecast.days[0].key;
  const firstMonth = todayKey.slice(0, 7);
  const lastMonth = forecast.days[forecast.days.length - 1].key.slice(0, 7);
  const monthStart = dayjs(`${monthKey}-01T00:00:00`);

  const cells: Cell[] = Array.from({ length: monthStart.daysInMonth() }, (_, i) => {
    const date = monthStart.add(i, 'day');
    const key = date.format(DAY_KEY);
    return { key, date: date.toDate(), day: daysByKey.get(key) ?? null };
  });
  const weeks = toCalendarWeeks(cells);
  const blankRows = WEEK_ROWS - weeks.length;

  const select = (key: string) => {
    setSelectedKey(key);
    setMonthKey(key.slice(0, 7));
    onSelect(key);
  };
  const moveMonth = (delta: number) => {
    setMonthKey(monthStart.add(delta, 'month').format(MONTH_KEY));
  };

  const selected = daysByKey.get(selectedKey) ?? forecast.days[0];

  return (
    <SheetContent
      side="bottom"
      className="mx-auto flex max-h-[90vh] max-w-md flex-col gap-3 overflow-y-auto rounded-t-[20px] outline-none"
      // 첫 바로가기에 포커스 테두리가 생기면 고른 것처럼 보인다 — 시트 자체에 포커스를 준다
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        (event.currentTarget as HTMLElement).focus();
      }}
      data-testid="forecast-date-sheet"
    >
      <SheetHeader>
        <SheetTitle>{t('title')}</SheetTitle>
        <SheetDescription className="text-xs leading-5">{t('description')}</SheetDescription>
      </SheetHeader>

      <div
        className="rounded-xl bg-secondary/60 px-4 py-3"
        aria-live="polite"
        data-testid="forecast-date-balance"
      >
        <p className="text-sm text-muted-foreground">
          {dayjs(selected.date).format(dateFormat('monthDayWeekday'))}
        </p>
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-lg font-semibold text-foreground">
          <ForecastHeadline mode={forecast.mode} balance={selected.balance} />
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {shortcuts.map((s) => (
          <Button
            key={s.kind}
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              'max-w-full rounded-full',
              s.key === selectedKey && 'border-primary bg-primary/10'
            )}
            aria-pressed={s.key === selectedKey}
            onClick={() => select(s.key)}
            data-testid="forecast-date-shortcut"
            data-kind={s.kind}
          >
            <span className="truncate">
              {s.kind === 'payday' ? t('payday', { name: s.name ?? '' }) : t(s.kind)}
            </span>
          </Button>
        ))}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('prevMonth')}
            disabled={monthKey <= firstMonth}
            onClick={() => moveMonth(-1)}
            data-testid="forecast-date-prev"
          >
            <ChevronLeft />
          </Button>
          <p
            className="text-sm font-semibold text-foreground"
            aria-live="polite"
            data-testid="forecast-date-month"
            data-month={monthKey}
          >
            {monthStart.format(dateFormat('monthYear'))}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('nextMonth')}
            disabled={monthKey >= lastMonth}
            onClick={() => moveMonth(1)}
            data-testid="forecast-date-next"
          >
            <ChevronRight />
          </Button>
        </div>

        <div role="grid">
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
              {week.map((cell, column) => (
                <div
                  key={cell?.key ?? `blank-${column}`}
                  role="gridcell"
                  className="flex h-10 items-center justify-center"
                >
                  {cell && (
                    <DayButton
                      cell={cell}
                      isToday={cell.key === todayKey}
                      isSelected={cell.key === selectedKey}
                      onSelect={select}
                    />
                  )}
                </div>
              ))}
            </div>
          ))}
          {blankRows > 0 && <div aria-hidden style={{ height: `${blankRows * 2.5}rem` }} />}
        </div>

        <div className="mt-1 flex justify-center gap-4 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Dot className="bg-income" />
            {t('legendIn')}
          </span>
          <span className="flex items-center gap-1.5">
            <Dot className="bg-expense" />
            {t('legendOut')}
          </span>
        </div>
      </div>

      <Button type="button" onClick={onDone} data-testid="forecast-date-done">
        {t('done')}
      </Button>
    </SheetContent>
  );
}

function Dot({ className }: { className: string }) {
  return <span aria-hidden className={cn('size-1.5 rounded-full', className)} />;
}

function DayButton({
  cell,
  isToday,
  isSelected,
  onSelect,
}: {
  cell: Cell;
  isToday: boolean;
  isSelected: boolean;
  onSelect: (key: string) => void;
}) {
  const t = useTranslations('cashbook.forecast.date');
  const { day } = cell;
  const hasIn = !!day && day.inflow > 0;
  const hasOut = !!day && day.outflow > 0;
  const flow = hasIn && hasOut ? 'both' : hasIn ? 'in' : hasOut ? 'out' : 'none';
  const date = dayjs(cell.date).format(dateFormat('monthDayWeekday'));

  return (
    <Button
      type="button"
      variant="ghost"
      disabled={!day}
      aria-pressed={isSelected}
      aria-current={isToday ? 'date' : undefined}
      aria-label={day ? t('dayLabel', { date, balance: formatCurrency(day.balance), flow }) : date}
      onClick={() => onSelect(cell.key)}
      data-testid={`forecast-day-${cell.key}`}
      className={cn(
        'relative size-10 rounded-full p-0 font-normal tabular-nums',
        isToday && 'font-semibold text-primary',
        isSelected &&
          'bg-primary font-semibold text-primary-foreground hover:bg-primary hover:text-primary-foreground'
      )}
    >
      {cell.date.getDate()}
      <span aria-hidden className="absolute bottom-1 flex gap-0.5">
        {hasIn && <Dot className={isSelected ? 'bg-primary-foreground' : 'bg-income'} />}
        {hasOut && <Dot className={isSelected ? 'bg-primary-foreground' : 'bg-expense'} />}
      </span>
    </Button>
  );
}
