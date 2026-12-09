'use client';

import { useTranslations } from 'next-intl';
import { Button, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@uandi/ui';
import { useCategoryLabels } from '@/i18n/cashbook-labels';
import type { CashbookEntryType } from '@/types';
import { formatAmount } from '@/utils/currency';
import { isExcludedByDefault, type DuplicateMatch } from '@/utils/cashbook-duplicate';

/** 비교 시트의 한쪽 — 새로 읽은 내역 또는 짝지어진 내역 */
type ComparedEntry = {
  type: CashbookEntryType;
  amount: number;
  /** 모르면 줄을 숨긴다(이 필드가 생기기 전에 만든 판정) */
  category?: string;
  description: string;
  date: string; // YYYY-MM-DD
};

type DuplicateCompareSheetProps = {
  entry: ComparedEntry;
  match: DuplicateMatch;
  /** 지금 추가 대상인지 — 강조할 버튼을 정한다 */
  selected: boolean;
  /** 결과만 보여 준다(말랑이 대화의 지난 카드) — 추가/빼기 버튼 대신 닫기만 둔다 */
  readOnly?: boolean;
  onInclude: () => void;
  onExclude: () => void;
  onClose: () => void;
};

/**
 * 중복·비슷한 내역이 **어떤 내역과 겹치는지** 나란히 보여 주는 시트.
 * 카드 한 줄에는 양쪽 설명이 다 들어가지 않아(좁은 화면에서 잘린다) 비교를 따로 뺐다.
 * 새로 읽은 내역과 짝지어진 내역의 날짜·설명·금액·카테고리를 자르지 않고 보여 주고, 그 자리에서 넣을지 뺄지 정한다.
 */
export function DuplicateCompareSheet({
  entry,
  match,
  selected,
  readOnly = false,
  onInclude,
  onExclude,
  onClose,
}: DuplicateCompareSheetProps) {
  const t = useTranslations('cashbook.parsed');
  const matched: ComparedEntry = {
    type: entry.type,
    // 중복 판정은 금액이 같을 때만 난다
    amount: entry.amount,
    category: match.matchedCategory,
    description: match.matchedDescription ?? '',
    date: match.existingDate,
  };
  const matchedLabel =
    match.kind === 'batch' && match.matchedSourceIndex !== undefined
      ? t('compareBatch', { n: match.matchedSourceIndex + 1 })
      : t('compareExisting');

  return (
    <SheetContent
      side="bottom"
      className="flex max-h-[90vh] flex-col rounded-t-[20px]"
      data-testid="duplicate-compare-sheet"
    >
      <SheetHeader>
        <SheetTitle>{t('compareTitle')}</SheetTitle>
        <SheetDescription>
          {isExcludedByDefault(match) ? t('compareHintDuplicate') : t('compareHintSimilar')}
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-3 overflow-y-auto py-4">
        <ComparedEntryBlock testId="duplicate-compare-new" label={t('compareNew')} entry={entry} />
        <ComparedEntryBlock
          testId="duplicate-compare-matched"
          label={matchedLabel}
          entry={matched}
        />
      </div>

      <div className="flex gap-2 border-t border-border pt-3">
        {readOnly ? (
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            {t('compareClose')}
          </Button>
        ) : (
          <>
            <Button
              type="button"
              data-testid="duplicate-compare-exclude"
              variant={selected ? 'secondary' : 'default'}
              className="flex-1"
              onClick={() => {
                onExclude();
                onClose();
              }}
            >
              {t('compareExclude')}
            </Button>
            <Button
              type="button"
              data-testid="duplicate-compare-include"
              variant={selected ? 'default' : 'secondary'}
              className="flex-1"
              onClick={() => {
                onInclude();
                onClose();
              }}
            >
              {t('compareInclude')}
            </Button>
          </>
        )}
      </div>
    </SheetContent>
  );
}

function ComparedEntryBlock({
  testId,
  label,
  entry,
}: {
  testId: string;
  label: string;
  entry: ComparedEntry;
}) {
  const t = useTranslations('cashbook.parsed');
  const labels = useCategoryLabels();
  return (
    <section data-testid={testId} className="rounded-xl border border-border bg-card p-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="mt-1.5 flex items-start justify-between gap-3">
        {/* 설명은 자르지 않는다 — 이 시트의 목적이 양쪽을 끝까지 읽는 것이다 */}
        <p className="min-w-0 break-words text-sm font-medium">
          {entry.description || t('noMemo')}
        </p>
        <span
          className={`shrink-0 text-sm font-semibold tabular-nums ${
            entry.type === 'income' ? 'text-income' : 'text-expense'
          }`}
        >
          {formatAmount(entry.amount, entry.type)}
        </span>
      </div>
      <p className="mt-1 break-words text-xs text-muted-foreground">
        {[entry.date, labels.group(entry.type), entry.category].filter(Boolean).join(' · ')}
      </p>
    </section>
  );
}
