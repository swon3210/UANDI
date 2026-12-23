'use client';

import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { cn } from '@uandi/ui';
import { formatAmount, formatCurrency } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import type { ForecastMode, ForecastMonth, VariableBasis } from '@/utils/forecast';

/** 0원에는 부호를 붙이지 않는다(-0원 방지). */
const signedAmount = (n: number, type: 'income' | 'expense') =>
  n === 0 ? formatCurrency(0) : formatAmount(n, type);

type ForecastMonthStripProps = {
  months: ForecastMonth[];
  mode: ForecastMode;
  variableBasis: VariableBasis;
};

function Row({
  label,
  value,
  tone,
  testId,
}: {
  label: string;
  value: string;
  tone?: string;
  testId?: string;
}) {
  return (
    <p className="flex items-baseline justify-between gap-2 text-xs" data-testid={testId}>
      <span className="whitespace-nowrap text-muted-foreground">{label}</span>
      <span className={cn('whitespace-nowrap tabular-nums', tone)}>{value}</span>
    </p>
  );
}

/**
 * 월별 요약 — 들어올 · 나갈 · 변동 지출 예상 · 월말 잔액(또는 변화). 가로 스크롤 카드.
 * `scroll-px-4`는 `px-4`와 짝이다. 빠지면 스냅이 여백을 무시하고 카드를 화면 끝에 붙인다.
 * 명세: docs/pages/inner/cashbook-forecast.md 「월별 요약」
 */
export function ForecastMonthStrip({ months, mode, variableBasis }: ForecastMonthStripProps) {
  const t = useTranslations('cashbook.forecast.month');
  const basisLabel =
    variableBasis === 'budget'
      ? t('basisBudget')
      : variableBasis === 'average'
        ? t('basisAverage')
        : null;

  const title = (m: ForecastMonth) => {
    const month = dayjs(m.start).format(dateFormat('monthShort'));
    if (m.partial === 'start') return t('rest', { month });
    if (m.partial === 'end')
      return t('until', { date: dayjs(m.end).format(dateFormat('monthDay')) });
    return month;
  };

  return (
    <div
      className="-mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 [scrollbar-width:none]"
      data-testid="forecast-month-strip"
    >
      {months.map((m) => (
        <article
          key={m.key}
          className="min-w-[176px] flex-1 snap-start space-y-1.5 rounded-xl border border-border bg-card p-3"
          data-testid="forecast-month"
          data-month={m.key}
        >
          <h3 className="text-sm font-semibold text-foreground">{title(m)}</h3>
          <Row label={t('inflow')} value={signedAmount(m.inflow, 'income')} tone="text-income" />
          <Row
            label={t('outflow')}
            value={signedAmount(m.outflow, 'expense')}
            tone="text-expense"
          />
          {basisLabel ? (
            <div data-testid="forecast-month-variable">
              <Row
                label={t('variable')}
                value={signedAmount(m.variable, 'expense')}
                tone="text-expense"
              />
              <p className="text-right text-[10px] text-muted-foreground">{basisLabel}</p>
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground" data-testid="forecast-month-variable">
              {t('noVariable')}
            </p>
          )}
          <div className="border-t border-border/60 pt-1.5">
            <Row
              label={mode === 'balance' ? t('endBalance') : t('endDelta')}
              value={formatCurrency(m.endBalance)}
              tone={cn('font-semibold', m.endBalance < 0 ? 'text-destructive' : 'text-foreground')}
            />
          </div>
        </article>
      ))}
    </div>
  );
}
