'use client';

import { useCategoryLabels } from '@/i18n/cashbook-labels';
import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { overlay } from 'overlay-kit';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { Button, Sheet, Switch } from '@uandi/ui';
import type { CashbookEntryType, EntryCategorySource } from '@/types';
import { formatAmount } from '@/utils/currency';
import { isExcludedByDefault, type DuplicateMatch } from '@/utils/cashbook-duplicate';
import { DuplicateCompareSheet } from './DuplicateCompareSheet';

export type ParsedEntryCardData = {
  type: CashbookEntryType;
  amount: number;
  category: string;
  description: string;
  date: string;
  confidence: number;
  duplicate?: DuplicateMatch | null;
  /** 계좌 내역의 단순 송금으로 판단된 항목. 소비가 아닐 수 있어 확인 대상으로 표시한다. */
  isTransfer?: boolean;
  /** 계좌 내역의 카드대금 출금. 카드로 쓴 내역과 겹칠 수 있어 기본으로 추가에서 빠진다. */
  isCardPayment?: boolean;
  /** 이 내역이 나온 첨부의 순번(겹쳐 찍힌 내역 판정용). 화면에는 쓰지 않는다. */
  sourceIndex?: number;
  /** 카테고리 출처. 사용자가 카테고리를 바꾸면 없앤다. 화면에는 쓰지 않는다. */
  categorySource?: EntryCategorySource;
  selected: boolean;
};

type ParsedEntryCardProps = {
  entry: ParsedEntryCardData;
  onClick: () => void;
  onToggleSelected: (selected: boolean) => void;
  /** 결과만 보여 준다 — 눌러서 수정할 수 없고 포함/제외 스위치도 없다(말랑이 대화의 지난 카드). */
  readOnly?: boolean;
};

const AMBER_BADGE =
  'shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';
const NEUTRAL_BADGE =
  'shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground';
const RED_BADGE =
  'shrink-0 rounded-full bg-destructive/10 px-1.5 py-0.5 text-[10px] font-medium text-destructive';

export function ParsedEntryCard({
  entry,
  onClick,
  onToggleSelected,
  readOnly = false,
}: ParsedEntryCardProps) {
  const t = useTranslations('cashbook.parsed');
  const labels = useCategoryLabels();
  const lowConfidence = entry.confidence < 0.7;
  const duplicate = entry.duplicate ?? null;
  // 기본으로 제외하는 중복(기존 내역·겹쳐 찍힘)만 빨갛게, 확인만 필요한 것은 노랗게 표시한다
  const isDuplicate = isExcludedByDefault(duplicate);
  const isSimilar = duplicate?.kind === 'similar';
  const needsReview = isSimilar || !!entry.isTransfer;
  const isUnselected = !entry.selected;
  // 어떤 내역과 겹치는지 한 줄로 알려 준다(배지만으로는 상대가 무엇인지 알 수 없다)
  const matchLine = (() => {
    if (!duplicate || duplicate.matchedDescription === undefined) return null;
    const description = duplicate.matchedDescription || t('noMemo');
    if (duplicate.kind === 'batch') {
      if (duplicate.matchedSourceIndex === undefined) return null;
      return t('matchedBatch', { n: duplicate.matchedSourceIndex + 1, description });
    }
    return t('matchedExisting', {
      date: dayjs(duplicate.existingDate).format('M/D'),
      description,
    });
  })();

  const openCompare = () => {
    if (!duplicate) return;
    overlay.open(({ isOpen, close, unmount }) => {
      const dismiss = () => {
        close();
        setTimeout(unmount, 300);
      };
      return (
        <Sheet open={isOpen} onOpenChange={(open) => !open && dismiss()}>
          <DuplicateCompareSheet
            entry={entry}
            match={duplicate}
            selected={entry.selected}
            readOnly={readOnly}
            onInclude={() => onToggleSelected(true)}
            onExclude={() => onToggleSelected(false)}
            onClose={dismiss}
          />
        </Sheet>
      );
    });
  };

  const borderClass = isDuplicate
    ? 'border-destructive/60 bg-destructive/5'
    : lowConfidence || needsReview
      ? 'border-amber-400/60 bg-amber-50/40 dark:bg-amber-500/5'
      : 'border-border bg-card';

  return (
    <div
      data-testid="parsed-entry-card"
      data-duplicate={isDuplicate ? 'true' : 'false'}
      data-selected={entry.selected ? 'true' : 'false'}
      className={`group relative w-full rounded-xl border p-3 text-left transition-colors ${borderClass}`}
    >
      <div className="flex w-full items-center gap-3">
        <button
          type="button"
          onClick={onClick}
          disabled={readOnly}
          className={`flex flex-1 items-center gap-3 min-w-0 text-left transition-opacity ${
            isUnselected ? 'opacity-50' : ''
          }`}
        >
          <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
            {labels.group(entry.type)}
          </span>
          <div className="flex-1 min-w-0">
            {/* 좁은 화면에서 배지가 카테고리 이름을 밀어내지 않도록 배지를 다음 줄로 넘긴다 */}
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span className="max-w-full truncate text-sm font-medium">{entry.category}</span>
              {duplicate?.kind === 'existing' && (
                <span data-testid="parsed-entry-duplicate-badge" className={RED_BADGE}>
                  {t('duplicate', { date: dayjs(duplicate.existingDate).format('M/D') })}
                </span>
              )}
              {duplicate?.kind === 'batch' && (
                <span data-testid="parsed-entry-batch-badge" className={RED_BADGE}>
                  {t('batchDuplicate')}
                </span>
              )}
              {isSimilar && (
                <span data-testid="parsed-entry-similar-badge" className={AMBER_BADGE}>
                  {t('similar', { date: dayjs(duplicate.existingDate).format('M/D') })}
                </span>
              )}
              {entry.isCardPayment && (
                <span data-testid="parsed-entry-card-payment-badge" className={NEUTRAL_BADGE}>
                  {t('cardPayment')}
                </span>
              )}
              {entry.isTransfer && (
                <span data-testid="parsed-entry-transfer-badge" className={AMBER_BADGE}>
                  {t('transfer')}
                </span>
              )}
              {!isDuplicate && lowConfidence && (
                <AlertTriangle
                  size={14}
                  className="shrink-0 text-amber-500"
                  aria-label={t('lowConfidence')}
                />
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate">
              {entry.description || t('noMemo')} · {entry.date}
            </p>
          </div>
          <span
            className={`text-sm font-semibold tabular-nums shrink-0 ${
              entry.type === 'income' ? 'text-income' : 'text-expense'
            } ${isUnselected ? 'line-through' : ''}`}
          >
            {formatAmount(entry.amount, entry.type)}
          </span>
        </button>
        {!readOnly && (
          <Switch
            data-testid="parsed-entry-toggle"
            aria-label={entry.selected ? t('exclude') : t('include')}
            checked={entry.selected}
            onCheckedChange={(v) => onToggleSelected(v)}
            className="shrink-0"
          />
        )}
      </div>
      {/* 짝지어진 내역 한 줄 요약. 카드 폭을 다 쓰고 줄바꿈하며, 누르면 양쪽을 나란히 보는 비교 시트가 열린다 */}
      {matchLine && (
        <Button
          type="button"
          variant="ghost"
          data-testid="parsed-entry-match"
          onClick={openCompare}
          className={`mt-1.5 h-auto w-full items-start justify-between gap-2 whitespace-normal p-0 text-left text-[11px] font-normal leading-snug hover:bg-transparent ${
            isDuplicate
              ? 'text-destructive hover:text-destructive'
              : 'text-amber-700 hover:text-amber-700 dark:text-amber-300 dark:hover:text-amber-300'
          } ${isUnselected ? 'opacity-50' : ''}`}
        >
          <span className="min-w-0 break-words">{matchLine}</span>
          <span className="flex shrink-0 items-center font-medium">
            {t('compare')}
            <ChevronRight size={12} aria-hidden />
          </span>
        </Button>
      )}
    </div>
  );
}
