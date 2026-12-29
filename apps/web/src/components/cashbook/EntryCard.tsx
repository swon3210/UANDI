'use client';

import { useTranslations } from 'next-intl';
import { Badge, cn } from '@uandi/ui';
import type { CashbookEntry, CashbookCategory } from '@/types';
import { formatAmount } from '@/utils/currency';
import { formatDay } from '@/utils/date';
import { CategoryIcon } from './CategoryIcon';
import { AuthorAvatar, type EntryAuthor } from './AuthorAvatar';

type EntryCardProps = {
  entry: CashbookEntry;
  category?: CashbookCategory;
  onClick: (entry: CashbookEntry) => void;
  showDate?: boolean;
  /** 내역 작성자. 전달되면 금액 옆에 작은 아바타로 표시한다. */
  author?: EntryAuthor;
};

export function EntryCard({ entry, category, onClick, showDate = false, author }: EntryCardProps) {
  const t = useTranslations('cashbook');
  const icon = category?.icon ?? '';
  const color = category?.color ?? '#78909C';

  return (
    <button
      type="button"
      data-testid={`entry-card-${entry.id}`}
      className="flex w-full items-center gap-3 rounded-xl bg-card border border-border p-3 text-left transition-colors hover:bg-muted/50"
      onClick={() => onClick(entry)}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
        style={{ backgroundColor: color + '20', color }}
      >
        <CategoryIcon name={icon} size={20} />
      </span>
      <div className="flex-1 min-w-0">
        <span className="inline-flex items-center gap-1.5 text-sm font-medium">
          {entry.category}
          {entry.autoRecord && (
            <Badge
              variant="secondary"
              data-testid="entry-auto-record-badge"
              className="h-5 px-1.5 text-[11px] font-normal text-muted-foreground"
            >
              {t('autoRecordBadge')}
            </Badge>
          )}
          {entry.splitGroup && (
            <Badge
              variant="secondary"
              data-testid="entry-split-badge"
              className="h-5 shrink-0 whitespace-nowrap px-1.5 text-[11px] font-normal text-muted-foreground"
            >
              {t('splitBadge')}
            </Badge>
          )}
        </span>
        {entry.description && (
          <p className="text-xs text-muted-foreground truncate">{entry.description}</p>
        )}
        {showDate && <p className="text-xs text-muted-foreground">{formatDay(entry.date)}</p>}
      </div>
      <AuthorAvatar author={author} />
      <span
        className={cn(
          'shrink-0 text-sm font-semibold tabular-nums',
          entry.type === 'income'
            ? 'text-income'
            : category?.subGroup === 'saving'
              ? 'text-saving'
              : 'text-expense'
        )}
      >
        {formatAmount(entry.amount, entry.type)}
      </span>
    </button>
  );
}
