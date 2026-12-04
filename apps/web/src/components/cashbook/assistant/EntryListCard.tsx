'use client';

import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { cn } from '@uandi/ui';
import { formatAmount } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import { CategoryIcon } from '../CategoryIcon';
import { findCategoryVisual, type CategoryVisualSource } from './category-visual';
import type { EntryListRow } from './assistant-types';

type EntryListCardProps = {
  entries: EntryListRow[];
  /** 조건에 맞은 전체 건수. 카드에 담은 것보다 많으면 "N건 더 있어요"를 붙인다 */
  matchedCount: number;
  /** 아이콘·색을 찾을 카테고리 목록 */
  categories?: CategoryVisualSource[];
};

/**
 * 말랑이가 내역을 읽고 답할 때 답 아래에 붙는 목록. 날짜·내용·금액을 줄 맞춰 보여 준다.
 * 읽기 전용이다 — 고치거나 더 보려면 아래 "자세히 보기"로 내역 화면을 연다.
 */
export function EntryListCard({ entries, matchedCount, categories = [] }: EntryListCardProps) {
  const t = useTranslations('cashbook.assistant.entryList');
  const more = matchedCount - entries.length;

  return (
    <section data-testid="entry-list-card" className="rounded-xl border border-border bg-card p-3">
      <h3 className="text-sm font-semibold text-foreground">
        {t('title', { count: matchedCount })}
      </h3>

      <ul className="mt-1 divide-y divide-border">
        {entries.map((entry, index) => {
          const { icon, color } = findCategoryVisual(categories, entry.category, entry.type);
          return (
            <li
              key={`${entry.date}-${index}`}
              data-testid="entry-list-row"
              className="flex items-center gap-3 py-2"
            >
              <span className="w-14 shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                {dayjs(entry.date).format(dateFormat('monthDay'))}
              </span>
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${color}20`, color }}
              >
                <CategoryIcon name={icon} size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-foreground">
                  {entry.description || t('noMemo')}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {entry.category}
                  {entry.authorName ? ` · ${entry.authorName}` : ''}
                </span>
              </span>
              <span
                className={cn(
                  'shrink-0 text-sm font-semibold tabular-nums',
                  entry.type === 'income' ? 'text-income' : 'text-expense'
                )}
              >
                {formatAmount(entry.amount, entry.type)}
              </span>
            </li>
          );
        })}
      </ul>

      {more > 0 && (
        <p data-testid="entry-list-more" className="pt-1 text-xs text-muted-foreground">
          {t('more', { count: more })}
        </p>
      )}
    </section>
  );
}
