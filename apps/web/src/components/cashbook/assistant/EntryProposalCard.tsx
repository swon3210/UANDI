'use client';

import { useTranslations } from 'next-intl';
import { CreditCard, FileQuestion, Landmark, ReceiptText } from 'lucide-react';
import { Button } from '@uandi/ui';
import { isExcludedByDefault } from '@/utils/cashbook-duplicate';
import { formatCurrency } from '@/utils/currency';
import { savedEntryCount } from '@/utils/split-entry';
import { ParsedEntryCard, type ParsedEntryCardData } from '../ParsedEntryCard';
import type { SplitReceipt } from '../SplitEntrySheet';
import { ActionCard } from './ActionCard';
import type { FileKind, ProposalStatus } from './assistant-types';

const FILE_KIND_ICON = {
  card: CreditCard,
  account: Landmark,
  unknown: FileQuestion,
} as const;

type EntryProposalCardProps = {
  entries: ParsedEntryCardData[];
  /** 파일에서 읽었으면 그 종류. 직접 쓴 내역이면 null */
  fileKind: FileKind | null;
  status: ProposalStatus;
  /** done일 때 저장한 건수 */
  savedCount?: number;
  /** 읽지 못한 첨부 수 / 첨부 전체 수 */
  failedCount?: number;
  totalCount?: number;
  onToggleEntry: (index: number, selected: boolean) => void;
  onEditEntry: (index: number) => void;
  /** 나눠진 내역의 조각 줄을 눌렀을 때 */
  onEditSplit: (index: number) => void;
  /** 따로 올린 나눌 영수증 중 아직 쓸 내역을 정하지 못한 것 */
  pendingReceipt?: SplitReceipt;
  /** 나눌 영수증을 올렸지만 품목을 읽지 못했다 */
  receiptUnread?: boolean;
  onApplyReceipt?: (index: number) => void;
  onDismissReceipt?: () => void;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * 저장하기 전에 확인받는 내역 묶음. 파일에서 읽은 내역은 항상, 직접 쓴 내역은 중복 의심·송금·
 * 낮은 신뢰도가 섞였을 때 이 카드로 온다. 규칙은 기존 미리보기 시트와 같다 —
 * 기존 내역과 같거나 겹쳐 찍힌 건 기본 제외, 비슷한 내역·송금은 표시만 하고 포함.
 * 내역은 접지 않고 모두 보여 준다 — 저장할 건수와 눈에 보이는 건수가 다르면 무엇이 저장되는지 알 수 없다.
 */
export function EntryProposalCard({
  entries,
  fileKind,
  status,
  savedCount,
  failedCount = 0,
  totalCount = 0,
  onToggleEntry,
  onEditEntry,
  onEditSplit,
  pendingReceipt,
  receiptUnread = false,
  onApplyReceipt,
  onDismissReceipt,
  onConfirm,
  onCancel,
}: EntryProposalCardProps) {
  const t = useTranslations('cashbook.assistant.entryProposal');
  const tParsed = useTranslations('cashbook.parsed');
  const tParse = useTranslations('cashbook.aiParse');

  const editable = status === 'pending' || status === 'failed';
  // 나눠진 내역은 조각 수만큼 저장된다
  const selectedCount = entries
    .filter((e) => e.selected)
    .reduce((sum, e) => sum + savedEntryCount(e), 0);
  const splitCount = entries.filter((e) => e.split).length;
  const duplicateCount = entries.filter((e) => isExcludedByDefault(e.duplicate ?? null)).length;
  const reviewCount = entries.filter((e) => e.duplicate?.kind === 'similar' || e.isTransfer).length;
  const cardPaymentCount = entries.filter(
    (e) => e.isCardPayment && !isExcludedByDefault(e.duplicate ?? null)
  ).length;
  const KindIcon = fileKind ? FILE_KIND_ICON[fileKind] : null;

  return (
    <ActionCard
      testId="entry-proposal-card"
      status={status}
      title={t('title')}
      doneTitle={t('done', { count: savedCount ?? selectedCount })}
      meta={t('count', { count: entries.length })}
      confirmLabel={t('confirm', { count: selectedCount })}
      confirmDisabled={selectedCount === 0}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <div className="space-y-2">
        {fileKind && KindIcon && (
          <div
            data-testid="file-kind-notice"
            data-kind={fileKind}
            className="flex items-start gap-2 rounded-lg bg-secondary px-2.5 py-2 text-xs text-secondary-foreground"
          >
            <KindIcon size={16} className="mt-px shrink-0" aria-hidden />
            <p className="min-w-0 break-keep">
              <span className="font-semibold">{t(`fileKind.${fileKind}`)}</span>
              {fileKind === 'account' && (
                <span className="text-muted-foreground"> {t('fileKind.accountHint')}</span>
              )}
            </p>
          </div>
        )}

        {editable && duplicateCount > 0 && (
          <p data-testid="entry-proposal-duplicate-notice" className="text-xs text-destructive">
            {t('duplicateNotice', { count: duplicateCount })}
          </p>
        )}
        {editable && reviewCount > 0 && (
          <p
            data-testid="entry-proposal-review-notice"
            className="text-xs text-amber-700 dark:text-amber-300"
          >
            {t('reviewNotice', { count: reviewCount })}
          </p>
        )}
        {editable && cardPaymentCount > 0 && (
          <p
            data-testid="entry-proposal-card-payment-notice"
            className="text-xs text-muted-foreground break-keep"
          >
            {t('cardPaymentNotice', { count: cardPaymentCount })}
          </p>
        )}
        {editable && splitCount > 0 && (
          <p
            data-testid="entry-proposal-split-notice"
            className="text-xs text-muted-foreground break-keep"
          >
            {t('splitNotice', { count: splitCount })}
          </p>
        )}
        {failedCount > 0 && (
          <p data-testid="entry-proposal-partial-failure" className="text-xs text-muted-foreground">
            {t('partialFailure', { total: totalCount, failed: failedCount })}
          </p>
        )}

        {editable && receiptUnread && (
          <p
            data-testid="entry-proposal-receipt-unread"
            className="text-xs text-muted-foreground break-keep"
          >
            {tParse('receiptUnread')}
          </p>
        )}
        {editable && pendingReceipt && (
          <div
            data-testid="entry-proposal-receipt-pick"
            className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-2 text-xs text-foreground"
          >
            <ReceiptText size={14} className="mt-0.5 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1 break-keep">
              {pendingReceipt.foreignCurrency
                ? tParsed('receiptPickForeign', { currency: pendingReceipt.foreignCurrency })
                : pendingReceipt.receiptTotal != null
                  ? tParsed('receiptPick', { total: formatCurrency(pendingReceipt.receiptTotal) })
                  : tParsed('receiptPickNoTotal')}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="entry-proposal-receipt-dismiss"
              className="-my-1 h-7 shrink-0 px-2 text-xs text-muted-foreground"
              onClick={onDismissReceipt}
            >
              {tParsed('receiptDismiss')}
            </Button>
          </div>
        )}

        <ul className="space-y-1.5">
          {entries.map((entry, index) => (
            <li key={index}>
              <ParsedEntryCard
                entry={entry}
                readOnly={!editable}
                onClick={() => onEditEntry(index)}
                onToggleSelected={(selected) => onToggleEntry(index, selected)}
                onEditSplit={() => onEditSplit(index)}
                onApplyReceipt={
                  editable && pendingReceipt && onApplyReceipt && entry.type === 'expense'
                    ? () => onApplyReceipt(index)
                    : undefined
                }
              />
            </li>
          ))}
        </ul>
      </div>
    </ActionCard>
  );
}
