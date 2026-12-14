'use client';

import dayjs from 'dayjs';
import { overlay } from 'overlay-kit';
import type { CurrencyCode } from '@uandi/cashbook-core';
import { Sheet } from '@uandi/ui';
import { SUB_GROUPS_BY_GROUP } from '@/constants/default-categories';
import type { CashbookCategory, CashbookEntryType } from '@/types';
import { splitCategoryNames, type EntrySplitProposal } from '@/utils/split-entry';
import { SplitEntrySheet } from './SplitEntrySheet';

type SplitAdjustTarget = {
  type: CashbookEntryType;
  amount: number;
  description: string;
  /** YYYY-MM-DD */
  date: string;
  split: EntrySplitProposal;
};

/**
 * 미리보기·말랑이 확인 카드의 나눠진 내역을 고치는 시트를 연다(docs/pages/inner/cashbook-split.md 「3단계」).
 * 저장하지 않고 카드의 조각만 바꾼다 — [적용]이면 새 조각, [나누지 않기]면 null을 돌려준다.
 */
export function openSplitAdjustSheet(options: {
  entry: SplitAdjustTarget;
  categories: CashbookCategory[];
  currency: CurrencyCode;
  submitLabel: string;
  onChange: (split: EntrySplitProposal | null) => void;
}) {
  const { entry, categories, currency, submitLabel, onChange } = options;
  const { parts, items, receiptTotal } = entry.split;
  overlay.open(({ isOpen, close, unmount }) => {
    const closeSheet = () => {
      close();
      setTimeout(unmount, 300);
    };
    return (
      <Sheet open={isOpen} onOpenChange={(open) => !open && closeSheet()}>
        <SplitEntrySheet
          entry={{
            type: entry.type,
            amount: entry.amount,
            category: parts[0].category,
            description: entry.description,
            date: dayjs(entry.date).toDate(),
          }}
          categoryNames={splitCategoryNames(
            categories,
            entry.type,
            SUB_GROUPS_BY_GROUP[entry.type]
          )}
          currency={currency}
          initialRows={parts.slice(1)}
          initialItems={items}
          initialReceiptTotal={receiptTotal}
          submitLabel={submitLabel}
          onUnsplit={() => {
            onChange(null);
            closeSheet();
          }}
          onSubmit={(nextParts, nextItems) => {
            onChange({ parts: nextParts, items: nextItems, receiptTotal });
            closeSheet();
          }}
          onClose={closeSheet}
        />
      </Sheet>
    );
  });
}
