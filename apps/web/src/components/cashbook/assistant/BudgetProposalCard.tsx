'use client';

import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Progress } from '@uandi/ui';
import { formatCurrency } from '@/utils/currency';
import { CategoryIcon } from '../CategoryIcon';
import { ActionCard } from './ActionCard';
import type { BudgetAmount, ProposalStatus } from './assistant-types';

type BudgetProposalCardProps = {
  /** set: 금액을 정한다 / delete: 예산을 없앤다(amount는 쓰지 않는다) */
  mode?: 'set' | 'delete';
  categoryName: string;
  icon: string;
  color: string;
  year: number;
  /** 월 평균으로 말했는지, 연간 총액으로 말했는지와 그 금액 */
  amount: BudgetAmount;
  /** 지금 정해져 있는 월 평균 예산. 없으면 null */
  previousMonthly?: number | null;
  /** 예산을 하나씩 정하는 중일 때의 진행 상황 */
  progress?: { done: number; total: number };
  status: ProposalStatus;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * 카테고리 하나의 예산 확인 카드(정하기·없애기). 말한 단위(한 달/1년)를 크게, 다른 단위를 작게 보여 준다.
 * 연간 총액은 12로 나눈 값을 한 달 금액으로 보여 준다(나머지는 12월에 붙는다).
 */
export function BudgetProposalCard({
  mode = 'set',
  categoryName,
  icon,
  color,
  year,
  amount,
  previousMonthly = null,
  progress,
  status,
  onConfirm,
  onCancel,
}: BudgetProposalCardProps) {
  const t = useTranslations('cashbook.assistant.budget');
  const isMonthly = amount.kind === 'monthly';
  const monthly = isMonthly ? amount.value : Math.floor(amount.value / 12);
  const annual = isMonthly ? amount.value * 12 : amount.value;

  if (mode === 'delete') {
    return (
      <ActionCard
        testId="budget-proposal-card"
        status={status}
        title={t('deleteTitle', { category: categoryName })}
        doneTitle={t('deleteDone', { category: categoryName })}
        meta={t('year', { year })}
        confirmLabel={t('confirmDelete')}
        confirmVariant="destructive"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: `${color}20`, color }}
          >
            <CategoryIcon name={icon} size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{t('monthly')}</p>
            <p
              data-testid="budget-proposal-amount"
              className="flex flex-wrap items-center gap-1.5 text-base font-bold tabular-nums"
            >
              <span className="text-muted-foreground line-through">
                {previousMonthly !== null ? formatCurrency(previousMonthly) : t('afterDelete')}
              </span>
              <ArrowRight size={14} className="shrink-0 text-muted-foreground" aria-hidden />
              <span className="text-foreground">{t('afterDelete')}</span>
            </p>
          </div>
        </div>
      </ActionCard>
    );
  }

  return (
    <ActionCard
      testId="budget-proposal-card"
      status={status}
      title={t('title', { category: categoryName })}
      doneTitle={t('done', { category: categoryName })}
      meta={t('year', { year })}
      confirmLabel={t('confirm')}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${color}20`, color }}
        >
          <CategoryIcon name={icon} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{isMonthly ? t('monthly') : t('annual')}</p>
          <p
            data-testid="budget-proposal-amount"
            className="truncate text-xl font-bold tabular-nums text-foreground"
          >
            {formatCurrency(amount.value)}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {isMonthly
              ? t('perYear', { amount: formatCurrency(annual) })
              : t('perMonth', { amount: formatCurrency(monthly) })}
          </p>
        </div>
      </div>

      <p data-testid="budget-proposal-previous" className="mt-2.5 text-xs text-muted-foreground">
        {previousMonthly !== null
          ? t('previous', { amount: formatCurrency(previousMonthly) })
          : t('noPrevious')}
      </p>

      {progress && progress.total > 0 && (
        <div className="mt-2.5 space-y-1">
          <Progress
            value={Math.min((progress.done / progress.total) * 100, 100)}
            className="h-1.5"
            aria-label={t('progress', progress)}
          />
          <p data-testid="budget-proposal-progress" className="text-[11px] text-muted-foreground">
            {t('progress', progress)}
          </p>
        </div>
      )}
    </ActionCard>
  );
}
