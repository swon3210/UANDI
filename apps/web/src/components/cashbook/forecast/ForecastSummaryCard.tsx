'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { AlertTriangle, TrendingDown } from 'lucide-react';
import { Button, cn } from '@uandi/ui';
import { formatCurrency } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import type { Forecast } from '@/utils/forecast';

export type ForecastSummaryData = Pick<
  Forecast,
  'mode' | 'todayBalance' | 'end' | 'lowest' | 'anchorDate' | 'anchorAgeDays' | 'isStale'
>;

type ForecastSummaryCardProps = {
  forecast: ForecastSummaryData;
  /** 기간 첫날(오늘). 최저점이 오늘이면 최저점 줄을 그리지 않는다. */
  today: Date;
  onBalanceClick: () => void;
};

/**
 * 현금흐름 결론 카드 — "이대로 가면 언제, 얼마가 남아?"에 한 번에 답한다.
 * 명세: docs/pages/inner/cashbook-forecast.md 「결론 카드」
 */
export function ForecastSummaryCard({ forecast, today, onBalanceClick }: ForecastSummaryCardProps) {
  const t = useTranslations('cashbook.forecast.summary');
  const { mode, todayBalance, end, lowest } = forecast;
  const isBalance = mode === 'balance';
  const day = (d: Date) => dayjs(d).format(dateFormat('monthDay'));

  const amountTag = (testId: string, tone?: string) =>
    function AmountChunks(chunks: ReactNode) {
      return (
        <span
          className={cn('text-2xl font-bold tabular-nums text-foreground', tone)}
          data-testid={testId}
        >
          {chunks}
        </span>
      );
    };

  // ── 결론 문장 ──
  let headline: ReactNode;
  if (isBalance) {
    headline =
      end.balance < 0
        ? t.rich('endShort', {
            amount: formatCurrency(-end.balance),
            b: amountTag('forecast-end-balance', 'text-destructive'),
          })
        : t.rich('endRemain', {
            amount: formatCurrency(end.balance),
            b: amountTag('forecast-end-balance'),
          });
  } else if (end.balance === 0) {
    headline = <span className="text-lg font-semibold text-foreground">{t('deltaFlat')}</span>;
  } else {
    headline = t.rich(end.balance > 0 ? 'deltaUp' : 'deltaDown', {
      amount: formatCurrency(Math.abs(end.balance)),
      b: amountTag('forecast-end-balance', end.balance > 0 ? 'text-income' : 'text-expense'),
    });
  }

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

      <div className={cn('space-y-0.5', isBalance && 'mt-3')}>
        <p className="text-sm text-muted-foreground">
          {t(isBalance ? 'endOn' : 'endBy', { date: day(end.date) })}
        </p>
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-lg font-semibold text-foreground">
          {headline}
        </p>
      </div>

      {lowestLine && <div className="mt-2">{lowestLine}</div>}

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/60 pt-3">
        <p className="min-w-0 text-xs leading-5 text-muted-foreground">
          {isBalance && forecast.anchorDate
            ? t('anchorFrom', { date: day(forecast.anchorDate) })
            : t('enterHint')}
        </p>
        <Button
          variant={isBalance ? 'outline' : 'default'}
          size="sm"
          className="shrink-0"
          onClick={onBalanceClick}
          data-testid="forecast-balance-button"
        >
          {isBalance ? t('adjust') : t('enter')}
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
