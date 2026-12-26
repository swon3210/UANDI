'use client';

import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { Button, cn } from '@uandi/ui';
import { formatAmount, formatCurrency } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import type { ForecastMode, ForecastMonth } from '@/utils/forecast';

/** 0원에는 부호를 붙이지 않는다(-0원 방지). */
const signedAmount = (n: number, type: 'income' | 'expense') =>
  n === 0 ? formatCurrency(0) : formatAmount(n, type);

type ForecastMonthStripProps = {
  months: ForecastMonth[];
  mode: ForecastMode;
  /** 고른 날 'YYYY-MM-DD'. 카드의 마지막 날과 같으면 고른 카드로 표시한다 */
  selectedKey: string;
  /** 카드를 눌렀을 때 — 그 달의 마지막 날 'YYYY-MM-DD' */
  onSelect: (key: string) => void;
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
    <span className="flex items-baseline justify-between gap-2 text-xs" data-testid={testId}>
      <span className="whitespace-nowrap text-muted-foreground">{label}</span>
      <span className={cn('whitespace-nowrap tabular-nums', tone)}>{value}</span>
    </span>
  );
}

/**
 * 월별 요약 — 들어올 · 나갈 · 변동 지출 예상 · 월말 잔액(또는 변화). 가로 스크롤 카드. 누르면 그 달 말일을 고른다.
 * `scroll-px-4`는 `px-4`와 짝이다. 빠지면 스냅이 여백을 무시하고 카드를 화면 끝에 붙인다.
 * `relative`는 카드 안의 `sr-only`(absolute)를 이 줄 안에 가둔다. 빠지면 숨은 글자가 줄 밖으로 나가 페이지가 옆으로 밀린다.
 * 명세: docs/pages/inner/cashbook-forecast.md 「월별 요약」
 */
export function ForecastMonthStrip({
  months,
  mode,
  selectedKey,
  onSelect,
}: ForecastMonthStripProps) {
  const t = useTranslations('cashbook.forecast.month');
  const basisLabel = {
    budget: t('basisBudget'),
    average: t('basisAverage'),
    none: null,
  };

  const title = (m: ForecastMonth) => {
    const month = dayjs(m.start).format(dateFormat('monthShort'));
    if (m.partial === 'start') return t('rest', { month });
    if (m.partial === 'end')
      return t('until', { date: dayjs(m.end).format(dateFormat('monthDay')) });
    return month;
  };

  return (
    <div
      className="relative -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 [scrollbar-width:none]"
      data-testid="forecast-month-strip"
    >
      {months.map((m) => {
        const endKey = dayjs(m.end).format('YYYY-MM-DD');
        const isSelected = endKey === selectedKey;
        const basis = basisLabel[m.variableBasis];
        return (
          // 버튼 안에는 문단·제목 태그를 둘 수 없어 span만 쓴다
          <Button
            key={m.key}
            type="button"
            variant="outline"
            aria-pressed={isSelected}
            onClick={() => onSelect(endKey)}
            className={cn(
              'flex h-auto min-w-[176px] flex-1 snap-start flex-col items-stretch justify-start gap-1.5 rounded-xl border-border bg-card p-3 text-left font-normal hover:bg-card hover:text-foreground',
              isSelected && 'border-primary ring-1 ring-inset ring-primary'
            )}
            data-testid="forecast-month"
            data-month={m.key}
          >
            <span className="text-sm font-semibold text-foreground">{title(m)}</span>
            <Row label={t('inflow')} value={signedAmount(m.inflow, 'income')} tone="text-income" />
            <Row
              label={t('outflow')}
              value={signedAmount(m.outflow, 'expense')}
              tone="text-expense"
            />
            {basis ? (
              <span data-testid="forecast-month-variable">
                <Row
                  label={t('variable')}
                  value={signedAmount(m.variable, 'expense')}
                  tone="text-expense"
                />
                <span className="block text-right text-[10px] text-muted-foreground">{basis}</span>
              </span>
            ) : (
              <span
                className="text-[11px] text-muted-foreground"
                data-testid="forecast-month-variable"
              >
                {t('noVariable')}
              </span>
            )}
            <span className="mt-auto border-t border-border/60 pt-1.5">
              <Row
                label={mode === 'balance' ? t('endBalance') : t('endDelta')}
                value={formatCurrency(m.endBalance)}
                tone={cn(
                  'font-semibold',
                  m.endBalance < 0 ? 'text-destructive' : 'text-foreground'
                )}
              />
            </span>
            <span className="sr-only">
              {t('select', { date: dayjs(m.end).format(dateFormat('monthDay')) })}
            </span>
          </Button>
        );
      })}
    </div>
  );
}
