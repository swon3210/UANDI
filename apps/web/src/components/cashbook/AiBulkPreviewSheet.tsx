'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { overlay } from 'overlay-kit';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { Sparkles, AlertCircle, CreditCard, ReceiptText, Split } from 'lucide-react';
import { Button, Sheet, SheetContent, SheetHeader, SheetTitle, Skeleton } from '@uandi/ui';
import type { CashbookCategory, NewCashbookEntry } from '@/types';
import { useDuplicateScopeEntries } from '@/hooks/useCashbook';
import { useCurrency } from '@/hooks/useCurrency';
import { useReadReceipt } from '@/hooks/useReadReceipt';
import { formatCurrency } from '@/utils/currency';
import {
  annotateDuplicates,
  isExcludedByDefault,
  isSelectedByDefault,
} from '@/utils/cashbook-duplicate';
import { toNewEntry } from '@/utils/cashbook-entry-draft';
import {
  applySplitChange,
  assignReceipt,
  expandSplitEntry,
  savedEntryCount,
  withSplitProposal,
  type EntrySplitProposal,
} from '@/utils/split-entry';
import { EntryForm } from './EntryForm';
import { openSplitAdjustSheet } from './openSplitAdjustSheet';
import { ParsedEntryCard, type ParsedEntryCardData } from './ParsedEntryCard';
import type { SplitReceipt } from './SplitEntrySheet';

/** 저장할 내역. AI가 고른 카테고리를 그대로 추가할 때만 `categorySource`가 있다(사용자가 바꿨으면 없다). */
export type ConfirmedEntry = NewCashbookEntry;

/**
 * 외부에서 받는 entry 타입 (selected/duplicate는 내부에서 계산).
 * 같이 올린 영수증의 품목(`receipt`)이 붙어 오면 나누기 제안(`split`)으로 바꿔 보여 준다.
 */
export type InitialParsedEntry = Omit<ParsedEntryCardData, 'selected' | 'duplicate' | 'split'> & {
  receipt?: SplitReceipt;
};

type AiBulkPreviewSheetProps = {
  initialEntries: InitialParsedEntry[];
  /**
   * 나눌 영수증 칸에 올린 사진에서 읽은 품목. 금액이 같은 내역이 한 건이면 그 내역에 붙이고,
   * 아니면 사용자가 고르게 한다 — docs/pages/inner/cashbook-split.md 「3단계」.
   */
  receipt?: SplitReceipt;
  categories: CashbookCategory[];
  coupleId: string | null;
  createdBy: string;
  onConfirm: (entries: ConfirmedEntry[]) => void;
  onClose: () => void;
  /** 작은 오버레이 패널 등에서 바텀시트 대신 전체 화면을 덮는 형태로 렌더한다. */
  fullScreen?: boolean;
};

export function AiBulkPreviewSheet(props: AiBulkPreviewSheetProps) {
  const parsedDates = useMemo(
    () => props.initialEntries.map((e) => e.date),
    [props.initialEntries]
  );
  const { entries: existing, isLoading } = useDuplicateScopeEntries(props.coupleId, parsedDates);

  // 기존 내역 조회가 끝난 뒤에 목록을 한 번만 만든다. 먼저 보여 주고 나중에 중복 결과로 다시 만들면
  // 그 사이 사용자가 한 토글·편집이 사라진다.
  if (isLoading) {
    return <AiBulkPreviewLoading fullScreen={props.fullScreen} onClose={props.onClose} />;
  }

  const duplicates = annotateDuplicates(props.initialEntries, existing);
  const assigned = assignReceipt(props.initialEntries, props.receipt);
  const annotated = assigned.entries.map<ParsedEntryCardData>((e, i) => ({
    ...withSplitProposal(e),
    duplicate: duplicates[i],
    selected: isSelectedByDefault(e, duplicates[i]),
  }));

  return (
    <AiBulkPreviewSheetBody
      initialAnnotatedEntries={annotated}
      unassignedReceipt={assigned.unassigned ?? undefined}
      categories={props.categories}
      coupleId={props.coupleId}
      createdBy={props.createdBy}
      onConfirm={props.onConfirm}
      onClose={props.onClose}
      fullScreen={props.fullScreen}
    />
  );
}

function sheetClassName(fullScreen?: boolean) {
  return fullScreen
    ? 'h-full max-h-none rounded-none flex flex-col'
    : 'rounded-t-[20px] max-h-[90vh] flex flex-col';
}

/** 기존 내역(중복 검사 대상)을 불러오는 동안의 자리 표시. */
function AiBulkPreviewLoading({
  fullScreen,
  onClose,
}: {
  fullScreen?: boolean;
  onClose: () => void;
}) {
  const t = useTranslations('cashbook.parsed');
  return (
    <SheetContent
      side="bottom"
      className={sheetClassName(fullScreen)}
      data-testid="ai-bulk-preview-loading"
    >
      <SheetHeader>
        <SheetTitle className="flex items-center gap-2">
          <Sparkles size={16} className="text-primary" />
          {t('title')}
        </SheetTitle>
      </SheetHeader>
      <div className="flex-1 space-y-2 overflow-y-auto py-4" aria-busy="true">
        <Skeleton className="h-[62px] w-full rounded-xl" />
        <Skeleton className="h-[62px] w-full rounded-xl" />
        <Skeleton className="h-[62px] w-full rounded-xl" />
      </div>
      <div className="flex gap-2 border-t border-border pt-3">
        <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button type="button" className="flex-1" disabled>
          {t('addCount', { count: 0 })}
        </Button>
      </div>
    </SheetContent>
  );
}

export type AiBulkPreviewSheetBodyProps = {
  initialAnnotatedEntries: ParsedEntryCardData[];
  /** 어느 내역에 쓸지 정하지 못한 영수증 — 카드에서 고르게 한다 */
  unassignedReceipt?: SplitReceipt;
  categories: CashbookCategory[];
  coupleId: string | null;
  createdBy: string;
  onConfirm: (entries: ConfirmedEntry[]) => void;
  onClose: () => void;
  fullScreen?: boolean;
};

/**
 * 미리보기 본문(프레젠테이션). 중복·송금 표시가 붙은 목록을 받아 토글·편집·확정을 처리한다.
 * 처음 받은 목록으로 상태를 만들고 이후 props 변화는 반영하지 않는다.
 */
export function AiBulkPreviewSheetBody({
  initialAnnotatedEntries,
  unassignedReceipt,
  categories,
  coupleId,
  createdBy,
  onConfirm,
  onClose,
  fullScreen,
}: AiBulkPreviewSheetBodyProps) {
  const t = useTranslations('cashbook.parsed');
  const tSplit = useTranslations('cashbook.split');
  const currency = useCurrency();
  const readReceipt = useReadReceipt();
  const [entries, setEntries] = useState<ParsedEntryCardData[]>(initialAnnotatedEntries);
  const [pendingReceipt, setPendingReceipt] = useState<SplitReceipt | null>(
    unassignedReceipt ?? null
  );

  const duplicateCount = entries.filter((e) => isExcludedByDefault(e.duplicate)).length;
  // 확인만 필요한 항목: 송금으로 보이는 내역, 하루 차이로 비슷한 기존 내역이 있는 내역
  const reviewCount = entries.filter(
    (e) => !isExcludedByDefault(e.duplicate) && (e.isTransfer || e.duplicate?.kind === 'similar')
  ).length;
  // 카드대금 출금: 카드 내역과 겹칠 수 있어 빼 뒀다고 알린다(중복으로 빠진 것은 중복 안내가 맡는다)
  const cardPaymentCount = entries.filter(
    (e) => e.isCardPayment && !isExcludedByDefault(e.duplicate)
  ).length;
  const splitCount = entries.filter((e) => e.split).length;
  // 나눠진 카드는 조각 수만큼 저장된다 — 버튼의 건수는 실제로 저장되는 내역 수다
  const selectedCount = entries
    .filter((e) => e.selected)
    .reduce((sum, e) => sum + savedEntryCount(e), 0);

  const handleToggle = (index: number, next: boolean) => {
    setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, selected: next } : e)));
  };

  /** 고르지 못한 영수증을 이 내역에 쓴다. 나눌 수 없으면 알리고 영수증은 그대로 둔다. */
  const handleApplyReceipt = (index: number) => {
    if (!pendingReceipt) return;
    const next = withSplitProposal({ ...entries[index], receipt: pendingReceipt });
    if (!next.split) {
      toast.error(t('receiptCannotSplit'));
      return;
    }
    setEntries((prev) => prev.map((e, i) => (i === index ? next : e)));
    setPendingReceipt(null);
  };

  const handleEditSplit = (index: number) => {
    const target = entries[index];
    openSplitAdjustSheet({
      entry: target,
      categories,
      currency,
      submitLabel: tSplit('apply'),
      onReadReceipt: (files) =>
        readReceipt({ files, type: target.type, categories, description: target.description }),
      onChange: (split: EntrySplitProposal | null) =>
        setEntries((prev) => prev.map((e, i) => (i === index ? applySplitChange(e, split) : e))),
    });
  };

  const handleEdit = (index: number) => {
    const target = entries[index];
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <EntryForm
          categories={categories}
          coupleId={coupleId}
          createdBy={createdBy}
          prefill={{
            type: target.type,
            amount: target.amount,
            category: target.category,
            description: target.description,
            date: target.date,
          }}
          onSubmit={(data) => {
            setEntries((prev) =>
              prev.map((e, i) =>
                i === index
                  ? {
                      type: data.type,
                      amount: data.amount,
                      category: data.category,
                      description: data.description,
                      date: dayjs(data.date.toDate()).format('YYYY-MM-DD'),
                      confidence: 1,
                      duplicate: null,
                      selected: true,
                      // 카테고리를 바꿨으면 사용자가 정한 것이다. 금액·날짜·메모만 고쳤으면 출처를 유지한다
                      ...(data.category === e.category && e.categorySource
                        ? { categorySource: e.categorySource }
                        : {}),
                      // 금액·카테고리를 바꾸면 조각의 합이 맞지 않으므로 나누기를 푼다
                      ...(e.split && data.amount === e.amount && data.category === e.category
                        ? { split: e.split }
                        : {}),
                    }
                  : e
              )
            );
          }}
          // 추가하기 전에 나누기 — 카드의 값으로 나누기 시트를 연다
          onSplit={() => handleEditSplit(index)}
          onClose={() => {
            close();
            setTimeout(unmount, 300);
          }}
        />
      </Sheet>
    ));
  };

  const handleConfirm = () => {
    const confirmed = entries
      .filter((e) => e.selected)
      .flatMap<ConfirmedEntry>((e) =>
        expandSplitEntry(e).map((draft) => toNewEntry(draft, createdBy))
      );
    onConfirm(confirmed);
    onClose();
  };

  return (
    <SheetContent
      side="bottom"
      className={sheetClassName(fullScreen)}
      data-testid="ai-bulk-preview-sheet"
    >
      <SheetHeader>
        <SheetTitle className="flex items-center gap-2">
          <Sparkles size={16} className="text-primary" />
          {t('title')}
        </SheetTitle>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto py-4">
        {duplicateCount > 0 && (
          <div
            data-testid="ai-bulk-duplicate-banner"
            className="mb-3 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
          >
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>{t('duplicateNotice', { count: duplicateCount })}</span>
          </div>
        )}
        {reviewCount > 0 && (
          <div
            data-testid="ai-bulk-review-banner"
            className="mb-3 flex items-start gap-2 rounded-lg border border-amber-400/50 bg-amber-50/60 p-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200"
          >
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>{t('reviewNotice', { count: reviewCount })}</span>
          </div>
        )}
        {cardPaymentCount > 0 && (
          <div
            data-testid="ai-bulk-card-payment-banner"
            className="mb-3 flex items-start gap-2 rounded-lg border border-border bg-secondary/60 p-3 text-xs text-secondary-foreground"
          >
            <CreditCard size={14} className="mt-0.5 shrink-0" />
            <span>{t('cardPaymentNotice', { count: cardPaymentCount })}</span>
          </div>
        )}
        {splitCount > 0 && (
          <div
            data-testid="ai-bulk-split-banner"
            className="mb-3 flex items-start gap-2 rounded-lg border border-border bg-secondary/60 p-3 text-xs text-secondary-foreground"
          >
            <Split size={14} className="mt-0.5 shrink-0" />
            <span>{t('splitNotice', { count: splitCount })}</span>
          </div>
        )}
        {pendingReceipt && (
          <div
            data-testid="ai-bulk-receipt-pick"
            className="mb-3 flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-foreground"
          >
            <ReceiptText size={14} className="mt-0.5 shrink-0 text-primary" />
            <span className="flex-1">
              {pendingReceipt.foreignCurrency
                ? t('receiptPickForeign', { currency: pendingReceipt.foreignCurrency })
                : pendingReceipt.receiptTotal != null
                  ? t('receiptPick', { total: formatCurrency(pendingReceipt.receiptTotal) })
                  : t('receiptPickNoTotal')}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="ai-bulk-receipt-dismiss"
              className="-my-1 h-7 shrink-0 px-2 text-xs text-muted-foreground"
              onClick={() => setPendingReceipt(null)}
            >
              {t('receiptDismiss')}
            </Button>
          </div>
        )}
        <p className="mb-3 text-xs text-muted-foreground">{t('hint')}</p>
        <div className="space-y-2">
          {entries.map((entry, index) => (
            <ParsedEntryCard
              key={index}
              entry={entry}
              onClick={() => handleEdit(index)}
              onToggleSelected={(next) => handleToggle(index, next)}
              onEditSplit={() => handleEditSplit(index)}
              onApplyReceipt={
                pendingReceipt && entry.type === 'expense'
                  ? () => handleApplyReceipt(index)
                  : undefined
              }
            />
          ))}
        </div>
      </div>

      <div className="flex gap-2 border-t border-border pt-3">
        <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button
          type="button"
          data-testid="ai-bulk-confirm"
          className="flex-1"
          onClick={handleConfirm}
          disabled={selectedCount === 0}
        >
          {t('addCount', { count: selectedCount })}
        </Button>
      </div>
    </SheetContent>
  );
}
