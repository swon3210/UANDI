'use client';

import { useTranslations } from 'next-intl';
import { formatAmount } from '@/utils/currency';

type FilterResultSummaryProps = {
  count: number;
  income: number;
  /** 저축·투자를 뺀 지출 */
  expense: number;
  /** 모은 돈(저축·투자) — docs/pages/inner/cashbook-saving.md */
  saving?: number;
};

/** 필터를 걸었을 때 요약 카드 아래에 붙는 한 줄. 0인 합계는 그리지 않는다. */
export function FilterResultSummary({
  count,
  income,
  expense,
  saving = 0,
}: FilterResultSummaryProps) {
  const t = useTranslations('cashbook');
  return (
    <div
      data-testid="filter-result-summary"
      className="mt-1.5 flex items-start justify-between gap-2 rounded-md bg-muted/60 px-3 py-1.5 text-xs"
    >
      <span className="shrink-0 text-muted-foreground">{t('history.filterResult', { count })}</span>
      <span className="flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5 tabular-nums">
        {income > 0 && <span className="text-income">{formatAmount(income, 'income')}</span>}
        {expense > 0 && <span className="text-expense">{formatAmount(expense, 'expense')}</span>}
        {saving > 0 && (
          <span className="text-saving">
            {t('monthlySummary.saving')} {formatAmount(saving, 'expense')}
          </span>
        )}
      </span>
    </div>
  );
}
