'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronDown, ChevronUp, Pencil } from 'lucide-react';
import { Button, cn } from '@uandi/ui';
import { formatMoneyShort } from '@/utils/currency';

export type BudgetProgressRowData = {
  name: string;
  budget: number;
  spent: number;
  /** 이 카테고리 예산을 고치는 화면. 없으면 수정 버튼을 그리지 않는다 */
  editHref?: string;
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

/** 접힌 상태에서 미리 보여 주는 카테고리 수 */
const PREVIEW_COUNT = 3;

/**
 * 바는 초록(세이지) 한 계열의 짙고 옅음으로 읽는다 — 쓴 만큼은 짙게, 남은 만큼은 옅게.
 * 붉은색은 예산을 넘었을 때만 쓴다.
 */
const TRACK_CLASS = 'bg-income/20';
const fillClass = (budget: number, spent: number) => (spent > budget ? 'bg-expense' : 'bg-income');

/**
 * 지출 합계 카드 아래에 붙는 예산 진행 (docs/pages/02-dashboard.md 「예산 진행」).
 * 소진율이 높은 카테고리 3개까지 미리 보이고, 나머지는 「더보기」로 펼친다.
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

  const hasMore = rows.length > PREVIEW_COUNT;
  const showsAll = expanded || !hasMore;
  const visibleRows = showsAll ? rows : rows.slice(0, PREVIEW_COUNT);
  // 접혀서 안 보이는 줄 가운데 예산을 넘은 것
  const hiddenOverCount = rows
    .slice(visibleRows.length)
    .filter((row) => row.spent > row.budget).length;

  return (
    <div data-testid="budget-progress" className="space-y-2">
      {/* 오늘 눈금의 이름표가 바 위에 놓일 자리를 둔다 */}
      <div className={cn('relative', paceRatio !== null && 'pt-5')}>
        <div
          role="meter"
          data-testid="budget-progress-bar"
          aria-label={t('title')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(percent, 100)}
          aria-valuetext={t('valueText', { percent })}
          className={cn('h-2 w-full overflow-hidden rounded-full', TRACK_CLASS)}
        >
          <div
            className={cn('h-full rounded-full transition-[width]', fillClass(budget, spent))}
            style={{ width: fillWidth(budget, spent) }}
          />
        </div>
        {paceRatio !== null ? (
          <span
            data-testid="budget-progress-pace"
            aria-hidden
            className="pointer-events-none absolute top-0 flex -translate-x-1/2 flex-col items-center gap-0.5"
            style={{ left: `${Math.min(Math.max(paceRatio, 0), 1) * 100}%` }}
          >
            <span className="text-[10px] font-medium leading-none text-muted-foreground">
              {t('today')}
            </span>
            <span className="h-4 w-0.5 rounded-full bg-muted-foreground" />
          </span>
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

      <div>
        <ul data-testid="budget-progress-rows" className="space-y-2 border-t border-border pt-3">
          {visibleRows.map((row) => (
            <li
              key={row.name}
              data-testid={`budget-progress-row-${row.name}`}
              className="flex items-center gap-1"
            >
              <div className="min-w-0 flex-1 space-y-1">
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
                <div className={cn('h-1 w-full overflow-hidden rounded-full', TRACK_CLASS)}>
                  <div
                    className={cn('h-full rounded-full', fillClass(row.budget, row.spent))}
                    style={{ width: fillWidth(row.budget, row.spent) }}
                  />
                </div>
              </div>
              {row.editHref ? (
                <Button
                  asChild
                  variant="ghost"
                  size="icon"
                  className="-mr-2 h-8 w-8 shrink-0 text-muted-foreground"
                >
                  <Link
                    href={row.editHref}
                    aria-label={t('editBudget', { name: row.name })}
                    data-testid={`budget-progress-edit-${row.name}`}
                  >
                    <Pencil size={13} />
                  </Link>
                </Button>
              ) : null}
            </li>
          ))}
          {showsAll && unbudgetedSpent > 0 ? (
            <li
              data-testid="budget-progress-unbudgeted"
              className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground"
            >
              <span>{t('unbudgeted')}</span>
              <span className="shrink-0 tabular-nums">{formatMoneyShort(unbudgetedSpent)}</span>
            </li>
          ) : null}
        </ul>
        {hasMore ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            data-testid="budget-progress-toggle"
            className="-mx-2 mt-1 h-7 gap-1 px-2 text-xs font-normal text-muted-foreground"
          >
            {expanded ? t('hideCategories') : t('showCategories')}
            {!expanded && hiddenOverCount > 0 ? (
              <span data-testid="budget-progress-over-count" className="text-expense">
                {t('overCount', { count: hiddenOverCount })}
              </span>
            ) : null}
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
