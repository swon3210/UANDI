'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown, ChevronUp, CreditCard, FileQuestion, Landmark } from 'lucide-react';
import { Button, cn } from '@uandi/ui';
import { isExcludedByDefault } from '@/utils/cashbook-duplicate';
import { ParsedEntryCard, type ParsedEntryCardData } from '../ParsedEntryCard';
import { ActionCard } from './ActionCard';
import type { FileKind, ProposalStatus } from './assistant-types';

/** 이 건수까지는 모두 보여 주고, 넘으면 접는다 */
const VISIBLE_COUNT = 5;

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
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * 저장하기 전에 확인받는 내역 묶음. 파일에서 읽은 내역은 항상, 직접 쓴 내역은 중복 의심·송금·
 * 낮은 신뢰도가 섞였을 때 이 카드로 온다. 규칙은 기존 미리보기 시트와 같다 —
 * 기존 내역과 같거나 겹쳐 찍힌 건 기본 제외, 비슷한 내역·송금은 표시만 하고 포함.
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
  onConfirm,
  onCancel,
}: EntryProposalCardProps) {
  const t = useTranslations('cashbook.assistant.entryProposal');
  const [expanded, setExpanded] = useState(false);

  const editable = status === 'pending' || status === 'failed';
  const selectedCount = entries.filter((e) => e.selected).length;
  const duplicateCount = entries.filter((e) => isExcludedByDefault(e.duplicate ?? null)).length;
  const reviewCount = entries.filter((e) => e.duplicate?.kind === 'similar' || e.isTransfer).length;
  const cardPaymentCount = entries.filter(
    (e) => e.isCardPayment && !isExcludedByDefault(e.duplicate ?? null)
  ).length;
  const hiddenCount = Math.max(entries.length - VISIBLE_COUNT, 0);
  const visible = expanded ? entries : entries.slice(0, VISIBLE_COUNT);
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
        {failedCount > 0 && (
          <p data-testid="entry-proposal-partial-failure" className="text-xs text-muted-foreground">
            {t('partialFailure', { total: totalCount, failed: failedCount })}
          </p>
        )}

        <ul className="space-y-1.5">
          {visible.map((entry, index) => (
            <li key={index}>
              <ParsedEntryCard
                entry={entry}
                readOnly={!editable}
                onClick={() => onEditEntry(index)}
                onToggleSelected={(selected) => onToggleEntry(index, selected)}
              />
            </li>
          ))}
        </ul>

        {hiddenCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn('w-full gap-1 text-muted-foreground')}
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            data-testid="entry-proposal-toggle-more"
          >
            {expanded ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
            {expanded ? t('less') : t('more', { count: hiddenCount })}
          </Button>
        )}
      </div>
    </ActionCard>
  );
}
