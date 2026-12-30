'use client';

import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { Button } from '@uandi/ui';
import { cn } from '@uandi/ui/lib/utils';
import { formatCurrency, formatCurrencyMan } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import type { CalendarDay } from '@/utils/cashbook-calendar';

type CashbookCalendarDayProps = {
  day: CalendarDay;
  isToday: boolean;
  isSelected: boolean;
  /** 날짜를 '12/24'처럼 달과 함께 적는다 */
  showMonth?: boolean;
  onSelect: (key: string) => void;
};

/** 칸이 좁아 1,000만 이상은 소수 자릿수를 버린다("1,234.5만" → "1,235만"). */
function formatCellAmount(amount: number): string {
  return formatCurrencyMan(amount, { manDecimals: amount >= 10_000_000 ? 0 : 1 });
}

/** 달력 격자의 날짜 칸 하나 — 날짜, 지출·모은 돈·수입 합계(줄인 금액), 예정 점. */
export function CashbookCalendarDay({
  day,
  isToday,
  isSelected,
  showMonth = false,
  onSelect,
}: CashbookCalendarDayProps) {
  const t = useTranslations('cashbook.history.calendar');
  const upcoming = day.promptViews.length;
  const labelValues = {
    date: dayjs(day.date).format(dateFormat('monthDayWeekdayShort')),
    expense: formatCurrency(day.expense),
    income: formatCurrency(day.income),
  };

  const dateLabel =
    upcoming > 0
      ? t('dayLabelUpcoming', { ...labelValues, count: upcoming })
      : t('dayLabel', labelValues);
  const ariaLabel =
    day.saving > 0
      ? `${dateLabel}, ${t('daySaving', { amount: formatCurrency(day.saving) })}`
      : dateLabel;

  return (
    <Button
      type="button"
      variant="ghost"
      data-testid={`calendar-day-${day.key}`}
      aria-pressed={isSelected}
      aria-current={isToday ? 'date' : undefined}
      aria-label={ariaLabel}
      onClick={() => onSelect(day.key)}
      className={cn(
        'relative flex h-auto min-h-14 w-full flex-col items-center justify-start gap-0.5 rounded-lg border border-transparent px-0.5 py-1 font-normal',
        isToday && 'border-primary',
        isSelected && 'bg-primary/10 hover:bg-primary/15'
      )}
    >
      <span className={cn('text-xs tabular-nums', isToday && 'font-semibold text-primary')}>
        {showMonth ? dayjs(day.date).format(dateFormat('calendarDay')) : day.date.getDate()}
      </span>
      {upcoming > 0 && (
        <span
          data-testid="calendar-day-upcoming"
          aria-hidden
          className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-muted-foreground/60"
        />
      )}
      {day.expense > 0 && (
        <span
          data-testid="calendar-day-expense"
          className="max-w-full truncate text-[10px] leading-tight tabular-nums text-expense"
        >
          {formatCellAmount(day.expense)}
        </span>
      )}
      {day.saving > 0 && (
        <span
          data-testid="calendar-day-saving"
          className="max-w-full truncate text-[10px] leading-tight tabular-nums text-saving"
        >
          {formatCellAmount(day.saving)}
        </span>
      )}
      {day.income > 0 && (
        <span
          data-testid="calendar-day-income"
          className="max-w-full truncate text-[10px] leading-tight tabular-nums text-income"
        >
          {formatCellAmount(day.income)}
        </span>
      )}
    </Button>
  );
}
