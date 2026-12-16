'use client';

import dayjs from 'dayjs';
import { overlay } from 'overlay-kit';
import type { CurrencyCode } from '@uandi/cashbook-core';
import { Sheet } from '@uandi/ui';
import { SUB_GROUPS_BY_GROUP } from '@/constants/default-categories';
import type { CashbookCategory, CashbookEntryType } from '@/types';
import {
  splitCategoryNames,
  type EntrySplitProposal,
  type SplitReceipt,
} from '@/utils/split-entry';
import { SplitEntrySheet } from './SplitEntrySheet';

type SplitAdjustTarget = {
  type: CashbookEntryType;
  amount: number;
  description: string;
  /** YYYY-MM-DD */
  date: string;
  category: string;
  /** 이미 나눠진 카드면 그 조각. 없으면 빈 시트로 연다(추가하기 전에 나누기). */
  split?: EntrySplitProposal;
};

/**
 * 미리보기·말랑이 확인 카드의 내역을 나누거나, 나눠진 내역을 고치는 시트를 연다
 * (docs/pages/inner/cashbook-split.md 「3단계」·「추가하기 전에 나누기」).
 * 저장하지 않고 카드의 조각만 바꾼다 — [적용]이면 새 조각, [나누지 않기]면 null을 돌려준다.
 * 아직 나누지 않은 내역이면 [나누지 않기]가 없고, `onReadReceipt`를 넘기면 영수증으로 채울 수 있다.
 */
export function openSplitAdjustSheet(options: {
  entry: SplitAdjustTarget;
  categories: CashbookCategory[];
  currency: CurrencyCode;
  submitLabel: string;
  onReadReceipt?: (files: File[]) => Promise<SplitReceipt | null>;
  onChange: (split: EntrySplitProposal | null) => void;
}) {
  const { entry, categories, currency, submitLabel, onReadReceipt, onChange } = options;
  const split = entry.split;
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
            category: split ? split.parts[0].category : entry.category,
            description: entry.description,
            date: dayjs(entry.date).toDate(),
          }}
          categoryNames={splitCategoryNames(
            categories,
            entry.type,
            SUB_GROUPS_BY_GROUP[entry.type]
          )}
          currency={currency}
          initialRows={split?.parts.slice(1)}
          initialItems={split?.items}
          initialReceiptTotal={split?.receiptTotal}
          initialConvertedFrom={split?.convertedFrom}
          submitLabel={submitLabel}
          // 이미 영수증으로 채운 카드는 다시 읽지 않는다
          onReadReceipt={split ? undefined : onReadReceipt}
          onUnsplit={
            split
              ? () => {
                  onChange(null);
                  closeSheet();
                }
              : undefined
          }
          onSubmit={(nextParts, nextItems, nextReceiptTotal, nextConvertedFrom) => {
            onChange({
              parts: nextParts,
              items: nextItems,
              receiptTotal: nextReceiptTotal,
              ...(nextConvertedFrom ? { convertedFrom: nextConvertedFrom } : {}),
            });
            closeSheet();
          }}
          onClose={closeSheet}
        />
      </Sheet>
    );
  });
}
