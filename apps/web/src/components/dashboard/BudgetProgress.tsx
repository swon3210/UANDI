'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button, cn } from '@uandi/ui';
import { getBudgetThreshold, type BudgetThreshold } from '@/utils/budget-progress';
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

/** 접힌 상태에서 보이는 카테고리 줄 수 */
const COLLAPSED_ROWS = 3;

const FILL_COLOR: Record<BudgetThreshold, string> = {
  safe: 'bg-income',
  warn80: 'bg-warning',
  over100: 'bg-expense',
  over120: 'bg-destructive',
};

const OVER_TEXT_COLOR: Record<BudgetThreshold, string> = {
  safe: 'text-foreground',
  warn80: 'text-foreground',
  over100: 'text-expense',
  over120: 'text-destructive',
};

const fillWidth = (budget: number, spent: number) =>
  `${Math.min(Math.max(spent / budget, 0), 1) * 100}%`;

/**
 * 지출 합계 카드 아래에 붙는 예산 진행 (docs/pages/02-dashboard.md 「예산 진행」).
 * 예산 대비 쓴 돈을 바로 보여 주고, 이번 달이면 오늘 위치 눈금으로 속도를 가늠하게 한다.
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

  const threshold = getBudgetThreshold(budget, spent);
  const percent = Math.round((spent / budget) * 100);
  const diff = budget - spent;
  const isCurrentMonth = paceRatio !== null;
  const status = isCurrentMonth
    ? diff >= 0
      ? t('left', { amount: formatMoneyShort(diff) })
      : t('over', { amount: formatMoneyShort(-diff) })
    : diff > 0
      ? t('pastUnder', { amount: formatMoneyShort(diff) })
      : diff < 0
        ? t('pastOver', { amount: formatMoneyShort(-diff) })
        : t('pastExact');

  const visibleRows = expanded ? rows : rows.slice(0, COLLAPSED_ROWS);

  return (
    <div data-testid="budget-progress" className="space-y-3">
      <div className="space-y-1.5">
        <div className="relative">
          <div
            role="meter"
            data-testid="budget-progress-bar"
            aria-label={t('title')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(percent, 100)}
            aria-valuetext={t('valueText', { percent })}
            className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className={cn('h-full rounded-full transition-[width]', FILL_COLOR[threshold])}
              style={{ width: fillWidth(budget, spent) }}
            />
          </div>
          {paceRatio !== null ? (
            <span
              data-testid="budget-progress-pace"
              title={t('today')}
              aria-hidden
              className="absolute -top-1 h-[18px] w-0.5 -translate-x-1/2 rounded-full bg-foreground/70"
              style={{ left: `${Math.min(Math.max(paceRatio, 0), 1) * 100}%` }}
            />
          ) : null}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <span
            data-testid="budget-progress-status"
            className={cn('text-sm font-semibold tabular-nums', OVER_TEXT_COLOR[threshold])}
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

        {dailyAllowance !== null || unbudgetedSpent > 0 ? (
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {dailyAllowance !== null ? (
              <span data-testid="budget-progress-daily" className="tabular-nums">
                {t('daily', { amount: formatMoneyShort(dailyAllowance) })}
              </span>
            ) : null}
            {unbudgetedSpent > 0 ? (
              <span data-testid="budget-progress-unbudgeted" className="tabular-nums">
                {t('unbudgeted', { amount: formatMoneyShort(unbudgetedSpent) })}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {rows.length > 0 ? (
        <div className="space-y-1">
          <ul data-testid="budget-progress-rows" className="space-y-2">
            {visibleRows.map((row) => {
              const rowThreshold = getBudgetThreshold(row.budget, row.spent);
              const over = row.spent - row.budget;
              return (
                <li
                  key={row.name}
                  data-testid={`budget-progress-row-${row.name}`}
                  className="space-y-1"
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate">{row.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {over > 0 ? (
                        <span
                          data-testid={`budget-progress-row-over-${row.name}`}
                          className={cn('mr-1.5 font-medium', OVER_TEXT_COLOR[rowThreshold])}
                        >
                          {t('over', { amount: formatMoneyShort(over) })}
                        </span>
                      ) : null}
                      {t('rowAmount', {
                        spent: formatMoneyShort(row.spent),
                        budget: formatMoneyShort(row.budget),
                      })}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn('h-full rounded-full', FILL_COLOR[rowThreshold])}
                      style={{ width: fillWidth(row.budget, row.spent) }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          {rows.length > COLLAPSED_ROWS ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              data-testid="budget-progress-toggle"
              className="-ml-2 h-7 gap-0.5 px-2 text-xs text-muted-foreground"
            >
              {expanded ? t('showLess') : t('showAll', { count: rows.length })}
              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
