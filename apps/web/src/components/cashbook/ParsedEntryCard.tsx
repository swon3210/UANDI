'use client';

import { useCategoryLabels } from '@/i18n/cashbook-labels';
import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { overlay } from 'overlay-kit';
import { AlertTriangle, ChevronRight, Split, ReceiptText } from 'lucide-react';
import { Button, Sheet, Switch, cn } from '@uandi/ui';
import type { CashbookEntryType, EntryCategorySource } from '@/types';
import { formatAmount, formatCurrency } from '@/utils/currency';
import { isExcludedByDefault, type DuplicateMatch } from '@/utils/cashbook-duplicate';
import { isReceiptSplit, type EntrySplitProposal } from '@/utils/split-entry';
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
  /** 같이 올린 영수증으로 나눠서 추가하는 내역이면 그 조각(docs/pages/inner/cashbook-split.md 「3단계」) */
  split?: EntrySplitProposal;
  selected: boolean;
};

type ParsedEntryCardProps = {
  entry: ParsedEntryCardData;
  onClick: () => void;
  onToggleSelected: (selected: boolean) => void;
  /**
   * 나누기 시트를 연다. 나눠진 내역이면 조각 줄에서, 아니면 카드 아래 [여러 카테고리로 나누기] 줄에서 부른다
   * (추가에 포함된 카드에만 보인다 — docs/pages/inner/cashbook-split.md 「추가하기 전에 나누기」).
   */
  onEditSplit?: () => void;
  /**
   * 따로 올린 영수증을 이 내역에 쓴다. 넘기면 [여러 카테고리로 나누기] 자리에 [이 내역에 영수증 쓰기]가 보인다
   * (영수증을 어느 내역에 쓸지 정해지지 않았을 때 — docs/pages/inner/cashbook-split.md 「3단계」).
   */
  onApplyReceipt?: () => void;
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
  onEditSplit,
  onApplyReceipt,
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
  // 영수증에서 읽은 품목이 있으면 영수증으로 나눈 것, 없으면 사용자가 직접 나눈 것
  const fromReceipt = !!entry.split && isReceiptSplit(entry.split);
  // 아직 나누지 않은 내역의 진입 줄 — 고르지 못한 영수증이 있으면 "이 내역에 쓰기"가 "나누기"를 대신한다
  const splitStart =
    entry.split || readOnly || !entry.selected
      ? null
      : onApplyReceipt
        ? {
            testId: 'parsed-entry-receipt-apply',
            onClick: onApplyReceipt,
            Icon: ReceiptText,
            label: t('receiptApply'),
            tone: 'font-medium text-primary hover:text-primary/80',
          }
        : onEditSplit
          ? {
              testId: 'parsed-entry-split-start',
              onClick: onEditSplit,
              Icon: Split,
              label: t('splitStart'),
              tone: 'font-normal text-muted-foreground hover:text-foreground',
            }
          : null;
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
              {/* 나눠진 카드는 한 카테고리로 저장되는 것처럼 보이지 않게, 카테고리 대신 결제처를 제목으로 쓴다 */}
              <span
                data-testid="parsed-entry-title"
                className="max-w-full truncate text-sm font-medium"
              >
                {entry.split ? entry.description || t('noMemo') : entry.category}
              </span>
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
              {entry.split && (
                <span data-testid="parsed-entry-split-badge" className={NEUTRAL_BADGE}>
                  {t('splitBadge', { count: entry.split.parts.length })}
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
              {entry.split
                ? t('splitTotalLine', { date: entry.date })
                : `${entry.description || t('noMemo')} · ${entry.date}`}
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
      {/* 나눠서 저장되는 조각. 조각마다 한 줄씩 보여 주고, 누르면 나누기 시트가 열려 고치거나 나누지 않게 할 수 있다 */}
      {entry.split && (
        <Button
          type="button"
          variant="ghost"
          data-testid="parsed-entry-split"
          onClick={onEditSplit}
          disabled={readOnly || !onEditSplit}
          className={`mt-2 h-auto w-full flex-col items-stretch gap-1.5 whitespace-normal rounded-lg bg-secondary/60 px-2.5 py-2 text-left text-xs font-normal leading-snug text-secondary-foreground hover:bg-secondary disabled:opacity-100 ${
            isUnselected ? 'opacity-50 disabled:opacity-50' : ''
          }`}
        >
          {/* 왜 나뉘었는지(영수증) 먼저 말하고, 합계에서 갈라진 가지로 조각을 보여 준다 */}
          <span className="flex items-start justify-between gap-2">
            <span className="flex min-w-0 items-start gap-1.5 font-medium">
              {fromReceipt ? (
                <ReceiptText size={14} className="mt-px shrink-0 text-primary" aria-hidden />
              ) : (
                <Split size={14} className="mt-px shrink-0 text-muted-foreground" aria-hidden />
              )}
              <span data-testid="parsed-entry-split-reason" className="break-keep">
                {fromReceipt ? t('splitFromReceipt') : t('splitManual')}
              </span>
            </span>
            {!readOnly && onEditSplit && (
              <span className="flex shrink-0 items-center font-medium">
                {t('splitEdit')}
                <ChevronRight size={12} aria-hidden />
              </span>
            )}
          </span>
          <span className="ml-1.5 flex flex-col gap-1 border-l-2 border-border pl-2.5">
            {entry.split.parts.map((part, index) => (
              <span
                key={`${part.category}-${index}`}
                data-testid="parsed-entry-split-part"
                className="flex items-baseline justify-between gap-2"
              >
                <span className="min-w-0 truncate">{part.category}</span>{' '}
                <span className="shrink-0 font-medium tabular-nums">
                  {formatCurrency(part.amount)}
                </span>
              </span>
            ))}
          </span>
          <span
            data-testid="parsed-entry-split-sum"
            className="flex items-baseline justify-between gap-2 border-t border-border/60 pt-1.5 text-muted-foreground"
          >
            <span>{t('splitSum', { count: entry.split.parts.length })}</span>{' '}
            <span className="shrink-0 tabular-nums">{formatCurrency(entry.amount)}</span>
          </span>
        </Button>
      )}
      {/* 아직 나누지 않은 내역 — 나눌 수 있다는 것을 카드에서 바로 알 수 있게 한다 */}
      {splitStart && (
        <Button
          type="button"
          variant="ghost"
          data-testid={splitStart.testId}
          onClick={splitStart.onClick}
          className={cn(
            '-mb-1 mt-1.5 h-auto w-full justify-start gap-1 p-0 text-[11px] hover:bg-transparent',
            splitStart.tone
          )}
        >
          <splitStart.Icon size={12} aria-hidden />
          {splitStart.label}
          <ChevronRight size={12} aria-hidden />
        </Button>
      )}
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
