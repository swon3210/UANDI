'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { AlertTriangle, ChevronDown, TrendingDown } from 'lucide-react';
import { Button, cn } from '@uandi/ui';
import { formatAmount, formatCurrency } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import type { Forecast, ForecastView } from '@/utils/forecast';
import { ForecastHeadline } from './ForecastHeadline';

export type ForecastSummaryData = Pick<
  Forecast,
  'mode' | 'todayBalance' | 'anchorDate' | 'anchorAgeDays' | 'isStale' | 'variableBasis'
>;

type ForecastSummaryCardProps = {
  forecast: ForecastSummaryData;
  /** 고른 날에서 본 예측 */
  view: Omit<ForecastView, 'items' | 'until'>;
  /** 기간 첫날(오늘). 최저점이 오늘이면 최저점 줄을 그리지 않는다. */
  today: Date;
  /** 날짜 버튼을 눌렀을 때 — 날짜 시트를 연다 */
  onDateClick?: () => void;
  onBalanceClick: () => void;
};

/**
 * 현금흐름 결론 카드 — 고른 날에 얼마가 남는지, 왜 그 금액인지, 언제가 가장 빠듯한지 답한다.
 * 명세: docs/pages/inner/cashbook-forecast.md 「결론 카드」
 */
export function ForecastSummaryCard({
  forecast,
  view,
  today,
  onDateClick,
  onBalanceClick,
}: ForecastSummaryCardProps) {
  const t = useTranslations('cashbook.forecast.summary');
  const { mode, todayBalance, anchorDate } = forecast;
  const { lowest } = view;
  const isBalance = mode === 'balance';
  const day = (d: Date) => dayjs(d).format(dateFormat('monthDay'));
  // 기준일은 지난 날짜라 해가 다르면 연도까지 적어야 앞날로 읽히지 않는다
  const anchorLabel = (d: Date) =>
    dayjs(d).isSame(today, 'year') ? day(d) : dayjs(d).format(dateFormat('full'));

  const dateTag = (chunks: ReactNode) =>
    onDateClick ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 gap-1 px-2.5 text-sm font-semibold text-foreground"
        aria-haspopup="dialog"
        onClick={onDateClick}
        data-testid="forecast-date-button"
        data-date={view.key}
      >
        {chunks}
        <ChevronDown aria-hidden />
        <span className="sr-only">{t('pickDate')}</span>
      </Button>
    ) : (
      <span>{chunks}</span>
    );

  const isToday = dayjs(view.date).isSame(today, 'day');

  // ── 최저점 ──
  const lowestIsToday = dayjs(lowest.date).isSame(today, 'day');
  let lowestLine: ReactNode = null;
  if (isBalance && !lowestIsToday) {
    const short = lowest.balance < 0;
    lowestLine = (
      <p
        className={cn(
          'flex items-center gap-1.5 text-sm',
          short ? 'font-medium text-destructive' : 'text-muted-foreground'
        )}
        data-testid="forecast-lowest"
      >
        {short ? <AlertTriangle size={14} aria-hidden /> : <TrendingDown size={14} aria-hidden />}
        <span>
          {short
            ? t.rich('lowestShort', {
                date: day(lowest.date),
                amount: formatCurrency(-lowest.balance),
                b: (c) => <b className="font-semibold tabular-nums">{c}</b>,
              })
            : t.rich('lowest', {
                date: day(lowest.date),
                amount: formatCurrency(lowest.balance),
                b: (c) => <b className="font-semibold tabular-nums text-foreground">{c}</b>,
              })}
        </span>
      </p>
    );
  } else if (!isBalance && lowest.balance < 0 && !lowestIsToday) {
    lowestLine = (
      <p
        className="flex items-center gap-1.5 text-sm text-muted-foreground"
        data-testid="forecast-lowest"
      >
        <TrendingDown size={14} aria-hidden />
        <span>
          {t.rich('lowestDelta', {
            date: day(lowest.date),
            amount: formatCurrency(-lowest.balance),
            b: (c) => <b className="font-semibold tabular-nums text-foreground">{c}</b>,
          })}
        </span>
      </p>
    );
  }

  return (
    <section
      className="rounded-xl border border-border bg-card p-4 shadow-sm"
      data-testid="forecast-summary"
    >
      {isBalance && (
        <p className="flex items-baseline justify-between gap-2 text-sm text-muted-foreground">
          <span>{t('todayBalance')}</span>
          <span
            className="font-semibold tabular-nums text-foreground"
            data-testid="forecast-today-balance"
          >
            {formatCurrency(todayBalance)}
          </span>
        </p>
      )}

      <div className={cn('space-y-1', isBalance && 'mt-3')}>
        <p className="flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground">
          {t.rich(isBalance ? 'endOn' : 'endBy', {
            date: dayjs(view.date).format(dateFormat('monthDayWeekday')),
            d: dateTag,
          })}
        </p>
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-lg font-semibold text-foreground">
          <ForecastHeadline mode={mode} balance={view.balance} testId="forecast-end-balance" />
        </p>
      </div>

      {!isToday && (
        <div className="mt-3 rounded-lg bg-secondary/60 px-3 py-2" data-testid="forecast-breakdown">
          <p className="text-xs text-muted-foreground">{t('breakdown.title')}</p>
          <div className="mt-1.5 space-y-1">
            <BreakdownItem kind="inflow" amount={view.inflow} />
            <BreakdownItem kind="outflow" amount={view.outflow} />
            {(forecast.variableBasis !== 'none' || view.variable > 0) && (
              <BreakdownItem kind="variable" amount={view.variable} />
            )}
          </div>
        </div>
      )}

      {view.isFar && (
        <p
          className="mt-2 text-xs leading-5 text-muted-foreground"
          data-testid="forecast-far-notice"
        >
          {t('far')}
        </p>
      )}

      {lowestLine && <div className="mt-2">{lowestLine}</div>}

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/60 pt-3">
        <p className="min-w-0 text-xs leading-5 text-muted-foreground">
          {isBalance && anchorDate
            ? t('anchorFrom', { date: anchorLabel(anchorDate) })
            : t('enterHint')}
        </p>
        <Button
          variant={isBalance ? 'outline' : 'default'}
          size="sm"
          className="shrink-0"
          onClick={onBalanceClick}
          data-testid="forecast-balance-button"
        >
          {t('enter')}
        </Button>
      </div>

      {isBalance && forecast.isStale && forecast.anchorAgeDays !== null && (
        <p
          className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800"
          data-testid="forecast-stale-notice"
        >
          {t('stale', { days: forecast.anchorAgeDays })}
        </p>
      )}
    </section>
  );
}

/** 근거 한 줄. 0원에는 부호를 붙이지 않는다. */
function BreakdownItem({
  kind,
  amount,
}: {
  kind: 'inflow' | 'outflow' | 'variable';
  amount: number;
}) {
  const t = useTranslations('cashbook.forecast.summary.breakdown');
  const type = kind === 'inflow' ? 'income' : 'expense';
  return (
    <p
      className="flex items-baseline justify-between gap-2 text-xs"
      data-testid={`forecast-breakdown-${kind}`}
    >
      <span className="text-muted-foreground">{t(kind)}</span>
      <span
        className={cn(
          'font-semibold tabular-nums',
          amount === 0 ? 'text-foreground' : type === 'income' ? 'text-income' : 'text-expense'
        )}
      >
        {amount === 0 ? formatCurrency(0) : formatAmount(amount, type)}
      </span>
    </p>
  );
}
