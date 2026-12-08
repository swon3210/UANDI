'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button, cn } from '@uandi/ui';
import { formatMoneyShort } from '@/utils/currency';

export type BudgetProgressRowData = {
  name: string;
  budget: number;
  spent: number;
};

type Props = {
  /** 범위 안 예산 합 (0보다 커야 한다 — 예산이 없으면 부모가 그리지 않는다) */
  budget: number;
  /** 예산이 있는 카테고리의 지출 합 */
  spent: number;
  /** 예산이 없는 카테고리의 지출 합. 0이면 줄을 그리지 않는다 */
  unbudgetedSpent: number;
  /** 오늘 위치(0~1) — 이번 달을 볼 때만. 지난 달이면 null */
  paceRatio: number | null;
  /** 변동 지출 기준 하루 쓸 수 있는 돈. 보여 주지 않을 땐 null */
  dailyAllowance: number | null;
  /** 예산이 있는 상위 카테고리, 소진율 내림차순 */
  rows: BudgetProgressRowData[];
};

const fillWidth = (budget: number, spent: number) =>
  `${Math.min(Math.max(spent / budget, 0), 1) * 100}%`;

/** 바 색은 두 가지뿐 — 예산 안이면 수입색(세이지), 넘으면 지출색 */
const fillColor = (budget: number, spent: number) => (spent > budget ? 'bg-expense' : 'bg-income');

/**
 * 지출 합계 카드 아래에 붙는 예산 진행 (docs/pages/02-dashboard.md 「예산 진행」).
 * 접힌 상태는 바 하나와 한 줄 요약뿐이고, 카테고리별 내용은 펼쳐야 보인다.
 */
export function BudgetProgress({
  budget,
  spent,
  unbudgetedSpent,
  paceRatio,
  dailyAllowance,
  rows,
}: Props) {
  const t = useTranslations('dashboard.budget');
  const [expanded, setExpanded] = useState(false);

  const percent = Math.round((spent / budget) * 100);
  const diff = budget - spent;
  const isOver = diff < 0;
  const isCurrentMonth = paceRatio !== null;
  const status = isCurrentMonth
    ? isOver
      ? t('over', { amount: formatMoneyShort(-diff) })
      : t('left', { amount: formatMoneyShort(diff) })
    : diff > 0
      ? t('pastUnder', { amount: formatMoneyShort(diff) })
      : isOver
        ? t('pastOver', { amount: formatMoneyShort(-diff) })
        : t('pastExact');

  // 카테고리가 하나뿐이고 예산 없는 지출도 없으면 펼칠 내용이 요약과 같다
  const hasDetails = rows.length > 1 || unbudgetedSpent > 0;
  const overCount = rows.filter((row) => row.spent > row.budget).length;

  return (
    <div data-testid="budget-progress" className="space-y-2">
      <div className="relative">
        <div
          role="meter"
          data-testid="budget-progress-bar"
          aria-label={t('title')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(percent, 100)}
          aria-valuetext={t('valueText', { percent })}
          className="h-2 w-full overflow-hidden rounded-full bg-muted"
        >
          <div
            className={cn('h-full rounded-full transition-[width]', fillColor(budget, spent))}
            style={{ width: fillWidth(budget, spent) }}
          />
        </div>
        {paceRatio !== null ? (
          <span
            data-testid="budget-progress-pace"
            title={t('today')}
            aria-hidden
            className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-muted-foreground"
            style={{ left: `${Math.min(Math.max(paceRatio, 0), 1) * 100}%` }}
          />
        ) : null}
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span
            data-testid="budget-progress-status"
            className={cn('text-sm font-semibold tabular-nums', isOver && 'text-expense')}
          >
            {status}
          </span>
          <span
            data-testid="budget-progress-budget"
            className="shrink-0 text-xs tabular-nums text-muted-foreground"
          >
            {t('budget', { amount: formatMoneyShort(budget) })}
          </span>
        </div>
        {dailyAllowance !== null ? (
          <p
            data-testid="budget-progress-daily"
            className="mt-0.5 text-xs tabular-nums text-muted-foreground"
          >
            {t('daily', { amount: formatMoneyShort(dailyAllowance) })}
          </p>
        ) : null}
      </div>

      {hasDetails ? (
        <div>
          {expanded ? (
            <ul
              data-testid="budget-progress-rows"
              className="space-y-2.5 border-t border-border pt-3"
            >
              {rows.map((row) => (
                <li
                  key={row.name}
                  data-testid={`budget-progress-row-${row.name}`}
                  className="space-y-1"
                >
                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="min-w-0 truncate">{row.name}</span>
                    <span
                      className={cn(
                        'shrink-0 tabular-nums',
                        row.spent > row.budget ? 'text-expense' : 'text-muted-foreground'
                      )}
                    >
                      {t('rowAmount', {
                        spent: formatMoneyShort(row.spent),
                        budget: formatMoneyShort(row.budget),
                      })}
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn('h-full rounded-full', fillColor(row.budget, row.spent))}
                      style={{ width: fillWidth(row.budget, row.spent) }}
                    />
                  </div>
                </li>
              ))}
              {unbudgetedSpent > 0 ? (
                <li
                  data-testid="budget-progress-unbudgeted"
                  className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground"
                >
                  <span>{t('unbudgeted')}</span>
                  <span className="shrink-0 tabular-nums">{formatMoneyShort(unbudgetedSpent)}</span>
                </li>
              ) : null}
            </ul>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            data-testid="budget-progress-toggle"
            className={cn(
              '-mx-2 h-7 gap-1 px-2 text-xs font-normal text-muted-foreground',
              expanded && 'mt-1'
            )}
          >
            {expanded ? t('hideCategories') : t('showCategories')}
            {!expanded && overCount > 0 ? (
              <span data-testid="budget-progress-over-count" className="text-expense">
                {t('overCount', { count: overCount })}
              </span>
            ) : null}
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
