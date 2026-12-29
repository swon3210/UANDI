'use client';

import { useTranslations } from 'next-intl';
import { formatCurrency } from '@/utils/currency';

type MonthlySummaryProps = {
  income: number;
  /** 저축·투자를 뺀 지출 */
  expense: number;
  /** 모은 돈(저축·투자). 0이면 줄을 그리지 않는다. */
  saving?: number;
  /** 수입 − 지출 − 모은 돈 */
  balance: number;
};

export function MonthlySummary({ income, expense, saving = 0, balance }: MonthlySummaryProps) {
  const t = useTranslations('cashbook.monthlySummary');
  return (
    <div
      className="rounded-xl bg-card border border-border p-4 space-y-2"
      data-testid="monthly-summary"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{t('income')}</span>
        <span className="text-base font-semibold tabular-nums text-income">
          +{formatCurrency(income)}
        </span>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{t('expense')}</span>
        <span className="text-base font-semibold tabular-nums text-expense">
          -{formatCurrency(expense)}
        </span>
      </div>
      {saving > 0 && (
        <div className="flex items-center justify-between" data-testid="summary-saving">
          <span className="text-sm text-muted-foreground">{t('saving')}</span>
          <span className="text-base font-semibold tabular-nums text-saving">
            -{formatCurrency(saving)}
          </span>
        </div>
      )}
      <div className="border-t border-border pt-2 flex items-center justify-between">
        <span className="text-sm font-medium">
          {saving > 0 ? t('balanceWithSaving') : t('balance')}
        </span>
        <span className="text-base font-bold tabular-nums">{formatCurrency(balance)}</span>
      </div>
    </div>
  );
}
