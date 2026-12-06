'use client';

import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { Check, Loader2, Undo2 } from 'lucide-react';
import { Button, cn } from '@uandi/ui';
import { formatAmount } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import { CategoryIcon } from '../CategoryIcon';
import { findCategoryVisual, type CategoryVisualSource } from './category-visual';
import type { SavedEntriesCardData, SavedEntry } from './assistant-types';

type SavedEntriesCardProps = {
  entries: SavedEntry[];
  status: SavedEntriesCardData['status'];
  /** 아이콘·색을 찾을 카테고리 목록 */
  categories?: CategoryVisualSource[];
  onUndo: () => void;
  /** 내역 줄을 누르면 수정 폼을 연다 */
  onEditEntry: (index: number) => void;
};

/**
 * 직접 쓴 내역을 바로 저장한 결과. 이미 저장된 상태이고, [되돌리기]로 지울 수 있다.
 * 되돌린 뒤에는 줄이 흐려지고 다시 누를 수 없다.
 */
export function SavedEntriesCard({
  entries,
  status,
  categories = [],
  onUndo,
  onEditEntry,
}: SavedEntriesCardProps) {
  const t = useTranslations('cashbook.assistant.saved');
  const isUndone = status === 'undone';
  const isUndoing = status === 'undoing';

  return (
    <section
      data-testid="saved-entries-card"
      data-status={status}
      className="rounded-xl border border-border bg-card p-3"
    >
      <header className="flex items-center gap-2">
        {!isUndone && (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-income/15 text-income">
            <Check size={13} strokeWidth={3} aria-hidden />
          </span>
        )}
        <h3
          className={cn(
            'min-w-0 flex-1 text-sm font-semibold',
            isUndone ? 'text-muted-foreground' : 'text-foreground'
          )}
        >
          {isUndone ? t('undone') : t('title', { count: entries.length })}
        </h3>
      </header>

      <ul className={cn('mt-2 divide-y divide-border', isUndone && 'opacity-50')}>
        {entries.map((entry, index) => {
          const { icon, color } = findCategoryVisual(categories, entry.category, entry.type);
          return (
            <li key={entry.id}>
              <button
                type="button"
                disabled={status !== 'saved'}
                onClick={() => onEditEntry(index)}
                aria-label={t('edit', { category: entry.category })}
                data-testid="saved-entry-row"
                className="flex w-full items-center gap-3 rounded-lg py-2 text-left transition-colors enabled:hover:bg-muted/50"
              >
                <span
                  aria-hidden
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg"
                  style={{ backgroundColor: `${color}20`, color }}
                >
                  <CategoryIcon name={icon} size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">
                    {entry.category}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {entry.description || t('noMemo')} ·{' '}
                    {dayjs(entry.date).format(dateFormat('monthDay'))}
                  </span>
                </span>
                <span
                  className={cn(
                    'shrink-0 text-sm font-semibold tabular-nums',
                    entry.type === 'income' ? 'text-income' : 'text-expense',
                    isUndone && 'line-through'
                  )}
                >
                  {formatAmount(entry.amount, entry.type)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {!isUndone && (
        <footer className="mt-1 flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isUndoing}
            onClick={onUndo}
            className="gap-1.5 text-muted-foreground"
            data-testid="saved-entries-undo"
          >
            {isUndoing ? <Loader2 className="animate-spin" aria-hidden /> : <Undo2 aria-hidden />}
            {isUndoing ? t('undoing') : t('undo')}
          </Button>
        </footer>
      )}
    </section>
  );
}
