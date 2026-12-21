'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { CalendarClock, Plus } from 'lucide-react';
import { Badge, Button, EmptyState, cn } from '@uandi/ui';
import { CategoryIcon } from '@/components/cashbook/CategoryIcon';
import { formatAmount } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import type { ForecastItem } from '@/utils/forecast';

export type ForecastItemView = ForecastItem & {
  /** 카테고리 아이콘(이름). 카테고리가 없으면 출처 기본 아이콘 */
  icon?: string;
  color?: string;
};

type ForecastUpcomingListProps = {
  items: ForecastItemView[];
  /** 계획 행을 눌렀을 때 */
  onPlanClick: (item: ForecastItemView) => void;
  onAddPlan: () => void;
};

function ItemRow({
  item,
  onPlanClick,
}: {
  item: ForecastItemView;
  onPlanClick: (i: ForecastItemView) => void;
}) {
  const t = useTranslations('cashbook.forecast.upcoming.source');
  const isPlan = item.source === 'plan';
  const body = (
    <>
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted"
        aria-hidden
      >
        {item.icon ? (
          <CategoryIcon name={item.icon} size={18} color={item.color} />
        ) : (
          <CalendarClock size={16} className="text-muted-foreground" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{item.label}</span>
        {item.note && item.note !== item.label && (
          <span className="block truncate text-xs text-muted-foreground">{item.note}</span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span
          className={cn(
            'text-sm font-semibold tabular-nums',
            item.type === 'income' ? 'text-income' : 'text-expense'
          )}
        >
          {formatAmount(item.amount, item.type)}
        </span>
        <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-medium">
          {t(item.source)}
        </Badge>
      </span>
    </>
  );

  const common = {
    'data-testid': 'forecast-item',
    'data-source': item.source,
    'data-date': dayjs(item.date).format('YYYY-MM-DD'),
  };

  if (isPlan) {
    return (
      <li>
        <button
          type="button"
          onClick={() => onPlanClick(item)}
          className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/60"
          {...common}
        >
          {body}
        </button>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-3 px-2 py-1.5" {...common}>
      {body}
    </li>
  );
}

/**
 * 다가오는 돈 — 날짜별로 묶은 정기 발생 · 계획 · 미리 적은 내역.
 * 명세: docs/pages/inner/cashbook-forecast.md 「다가오는 돈」
 */
export function ForecastUpcomingList({ items, onPlanClick, onAddPlan }: ForecastUpcomingListProps) {
  const t = useTranslations('cashbook.forecast.upcoming');
  const groups = useMemo(() => {
    const out: { key: string; date: Date; items: ForecastItemView[] }[] = [];
    for (const it of items) {
      const key = dayjs(it.date).format('YYYY-MM-DD');
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(it);
      else out.push({ key, date: it.date, items: [it] });
    }
    return out;
  }, [items]);

  return (
    <section data-testid="forecast-upcoming-list">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-base font-semibold text-foreground">{t('title')}</h2>
        <Button variant="outline" size="sm" onClick={onAddPlan} data-testid="forecast-add-plan">
          <Plus size={14} className="mr-1" aria-hidden />
          {t('addPlan')}
        </Button>
      </div>

      {groups.length === 0 ? (
        <div data-testid="forecast-empty">
          <EmptyState
            icon={<CalendarClock size={40} className="text-muted-foreground" />}
            title={t('emptyTitle')}
            description={t('emptyDescription')}
            action={<Button onClick={onAddPlan}>{t('emptyAction')}</Button>}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card px-2 py-1">
          {groups.map((g, i) => (
            <div key={g.key} className={cn('py-1', i > 0 && 'border-t border-border/60')}>
              <p className="px-2 pb-0.5 pt-1.5 text-xs font-medium text-muted-foreground">
                {dayjs(g.date).format(dateFormat('monthDayWeekday'))}
              </p>
              <ul>
                {g.items.map((it) => (
                  <ItemRow key={it.id} item={it} onPlanClick={onPlanClick} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
