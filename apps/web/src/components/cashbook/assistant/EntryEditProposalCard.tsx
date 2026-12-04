'use client';

import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { ArrowRight } from 'lucide-react';
import { Checkbox, cn } from '@uandi/ui';
import type { ResolvedEntryChanges } from '@/lib/assistant/entry-edit';
import { formatAmount } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import { CategoryIcon } from '../CategoryIcon';
import { ActionCard } from './ActionCard';
import { findCategoryVisual, type CategoryVisualSource } from './category-visual';
import type { EntryEditRow, ProposalStatus } from './assistant-types';

type EntryEditProposalCardProps = {
  operation: 'update' | 'delete';
  /** 바꿀 값(update일 때) */
  changes?: ResolvedEntryChanges;
  entries: EntryEditRow[];
  /** 조건에 맞은 전체 건수. entries보다 많으면 일부만 보여 준다고 알린다 */
  matchedCount: number;
  /** 찾은 기간(YYYY-MM-DD) */
  range: { start: string; end: string };
  status: ProposalStatus;
  /** done일 때 고치거나 지운 건수 */
  doneCount?: number;
  /** 아이콘·색을 찾을 카테고리 목록 */
  categories?: CategoryVisualSource[];
  onToggleEntry: (index: number, selected: boolean) => void;
  onConfirm: () => void;
  onCancel: () => void;
};

const CHANGE_FIELDS = ['type', 'category', 'amount', 'date', 'description'] as const;

/**
 * 말랑이가 찾은 내역을 고치거나 지우기 전에 확인받는 카드.
 * 찾은 내역을 모두 보여 주고(기본으로 모두 고름) 고른 것만 바꾼다. 기간은 찾은 범위를 그대로 적어,
 * 말랑이가 어디서 찾았는지 알 수 있게 한다.
 */
export function EntryEditProposalCard({
  operation,
  changes = {},
  entries,
  matchedCount,
  range,
  status,
  doneCount,
  categories = [],
  onToggleEntry,
  onConfirm,
  onCancel,
}: EntryEditProposalCardProps) {
  const t = useTranslations('cashbook.assistant.entryEdit');
  const isDelete = operation === 'delete';
  const editable = status === 'pending' || status === 'failed';
  const selectedCount = entries.filter((e) => e.selected).length;
  const changeFields = CHANGE_FIELDS.filter((field) => changes[field] !== undefined);

  const formatDate = (date: string) => dayjs(date).format(dateFormat('monthDay'));
  const formatChange = (field: (typeof CHANGE_FIELDS)[number]) => {
    switch (field) {
      case 'type':
        return t(`types.${changes.type!}`);
      case 'amount':
        return formatAmount(changes.amount!, changes.type ?? 'expense');
      case 'date':
        return formatDate(changes.date!);
      case 'category':
        return changes.category!;
      case 'description':
        return changes.description || t('noMemo');
    }
  };

  return (
    <ActionCard
      testId="entry-edit-proposal-card"
      status={status}
      title={isDelete ? t('deleteTitle') : t('updateTitle')}
      doneTitle={
        isDelete
          ? t('deleteDone', { count: doneCount ?? selectedCount })
          : t('updateDone', { count: doneCount ?? selectedCount })
      }
      meta={t('selected', { selected: selectedCount, total: entries.length })}
      confirmLabel={
        isDelete
          ? t('confirmDelete', { count: selectedCount })
          : t('confirmUpdate', { count: selectedCount })
      }
      confirmVariant={isDelete ? 'destructive' : 'default'}
      confirmDisabled={selectedCount === 0}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {changeFields.length > 0 && (
        <div
          data-testid="entry-edit-changes"
          className="mb-2 space-y-1 rounded-lg bg-secondary/60 p-2.5"
        >
          <p className="text-[11px] text-muted-foreground">{t('changeTo')}</p>
          <dl className="space-y-1">
            {changeFields.map((field) => (
              <div key={field} className="flex items-center gap-2 text-xs">
                <dt className="w-14 shrink-0 text-muted-foreground">{t(`fields.${field}`)}</dt>
                <dd className="min-w-0 flex-1 break-all font-medium text-foreground">
                  {formatChange(field)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <ul className="divide-y divide-border">
        {entries.map((entry, index) => {
          const { icon, color } = findCategoryVisual(categories, entry.category, entry.type);
          const changesCategory =
            changes.category !== undefined && changes.category !== entry.category;
          return (
            <li key={entry.id}>
              <label
                data-testid="entry-edit-row"
                data-selected={entry.selected ? 'true' : 'false'}
                className={cn(
                  'flex items-center gap-3 py-2',
                  editable ? 'cursor-pointer' : 'cursor-default'
                )}
              >
                <Checkbox
                  checked={entry.selected}
                  disabled={!editable}
                  onCheckedChange={(checked) => onToggleEntry(index, checked === true)}
                  aria-label={t('toggle', {
                    category: entry.category,
                    amount: formatAmount(entry.amount, entry.type),
                  })}
                />
                <span
                  aria-hidden
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-lg',
                    !entry.selected && 'opacity-50'
                  )}
                  style={{ backgroundColor: `${color}20`, color }}
                >
                  <CategoryIcon name={icon} size={20} />
                </span>
                <span className={cn('min-w-0 flex-1', !entry.selected && 'opacity-50')}>
                  <span className="flex min-w-0 items-center gap-1 text-sm font-medium text-foreground">
                    <span
                      className={cn(
                        'truncate',
                        (changesCategory || (isDelete && entry.selected)) &&
                          'text-muted-foreground line-through'
                      )}
                    >
                      {entry.category}
                    </span>
                    {changesCategory && entry.selected && (
                      <>
                        <ArrowRight
                          size={12}
                          className="shrink-0 text-muted-foreground"
                          aria-hidden
                        />
                        <span className="truncate">{changes.category}</span>
                      </>
                    )}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {entry.description || t('noMemo')} · {formatDate(entry.date)}
                  </span>
                </span>
                <span
                  className={cn(
                    'shrink-0 text-sm font-semibold tabular-nums',
                    entry.type === 'income' ? 'text-income' : 'text-expense',
                    !entry.selected && 'opacity-50',
                    isDelete && entry.selected && 'line-through'
                  )}
                >
                  {formatAmount(entry.amount, entry.type)}
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <p data-testid="entry-edit-range" className="mt-2 text-[11px] text-muted-foreground">
        {t('range', {
          start: dayjs(range.start).format(dateFormat('dotDate')),
          end: dayjs(range.end).format(dateFormat('dotDate')),
        })}
      </p>
      {matchedCount > entries.length && (
        <p data-testid="entry-edit-more" className="mt-1 text-[11px] text-muted-foreground">
          {t('more', { total: matchedCount, shown: entries.length })}
        </p>
      )}
    </ActionCard>
  );
}
