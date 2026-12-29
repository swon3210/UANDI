'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@uandi/ui';
import { formatCurrency } from '@/utils/currency';
import type { ForecastMode } from '@/utils/forecast';

type ForecastHeadlineProps = {
  mode: ForecastMode;
  /** 잔액 모드: 그날 잔액 / 순변화 모드: 오늘부터 늘고 준 양 */
  balance: number;
  /** 금액에 붙는 testid */
  testId?: string;
};

/** "1,700,000원 남아요 / 모자라요 / 늘어나요 / 줄어요" — 결론 카드와 날짜 시트가 같은 문장을 쓴다. */
export function ForecastHeadline({ mode, balance, testId }: ForecastHeadlineProps) {
  const t = useTranslations('cashbook.forecast.summary');

  if (mode === 'delta' && balance === 0) return <>{t('deltaFlat')}</>;

  const short = balance < 0;
  const key =
    mode === 'balance' ? (short ? 'endShort' : 'endRemain') : short ? 'deltaDown' : 'deltaUp';
  const tone =
    mode === 'balance'
      ? short
        ? 'text-destructive'
        : 'text-foreground'
      : short
        ? 'text-expense'
        : 'text-income';

  return t.rich(key, {
    amount: formatCurrency(Math.abs(balance)),
    b: (chunks: ReactNode) => (
      <span className={cn('text-2xl font-bold tabular-nums', tone)} data-testid={testId}>
        {chunks}
      </span>
    ),
  });
}
