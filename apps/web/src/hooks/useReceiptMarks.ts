'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { MAX_RECEIPT_IMAGES } from '@/lib/ai/parse-receipt-core';
import type { AttachmentPurpose } from '@/components/cashbook/AttachmentThumbnail';
import type { AttachedImage, ParseAttachment } from '@/hooks/useParseAttachments';

/** 이 첨부를 영수증으로 쓰면 읽게 되는 장수 — 사진은 1장, PDF는 페이지 수 */
const pageCount = (attachment: ParseAttachment) =>
  attachment.kind === 'pdf' ? attachment.pages.length : 1;

/** 영수증만 있고 나눌 결제(글·결제 내역 첨부)가 없는지 — 이대로는 보낼 것이 없다. */
export function receiptsNeedEntries(
  text: string,
  attachments: { id: string }[],
  receiptIds: string[]
): boolean {
  return (
    receiptIds.length > 0 && !text.trim() && attachments.every((a) => receiptIds.includes(a.id))
  );
}

/**
 * 올린 첨부(사진·PDF) 가운데 "영수증"으로 쓸 것을 표시한다(한 결제, 합쳐서 최대 `MAX_RECEIPT_IMAGES`장)
 * — docs/pages/inner/cashbook-split.md 「3단계」. 첨부는 한 곳(`useParseAttachments`)에 모으고,
 * 올린 뒤에 썸네일의 버튼으로 종류를 바꾼다. 표시하지 않은 첨부는 내역으로 읽는다.
 * PDF는 파일 단위로 표시하고, 장수는 페이지 수로 센다.
 */
export function useReceiptMarks(attachments: ParseAttachment[]) {
  const t = useTranslations('cashbook');
  const [marked, setMarked] = useState<string[]>([]);

  // 지운 첨부의 표시는 버린다
  const receiptIds = marked.filter((id) => attachments.some((a) => a.id === id));
  const receipts = attachments.filter((a) => receiptIds.includes(a.id));
  const entries = attachments.filter((a) => !receiptIds.includes(a.id));

  const setPurpose = (id: string, purpose: AttachmentPurpose) => {
    const isReceipt = receiptIds.includes(id);
    if (purpose === 'entries') {
      if (isReceipt) setMarked(receiptIds.filter((other) => other !== id));
      return;
    }
    if (isReceipt) return;
    const target = attachments.find((a) => a.id === id);
    if (!target) return;
    const used = receipts.reduce((sum, a) => sum + pageCount(a), 0);
    if (used + pageCount(target) > MAX_RECEIPT_IMAGES) {
      toast.warning(t('toasts.receiptMarkTooMany', { max: MAX_RECEIPT_IMAGES }));
      return;
    }
    setMarked([...receiptIds, id]);
  };

  const entryImages = entries.filter((a): a is AttachedImage => a.kind === 'image');

  return {
    /** 이 첨부를 무엇으로 읽는지 */
    purposeOf: (id: string): AttachmentPurpose => (receiptIds.includes(id) ? 'receipt' : 'entries'),
    setPurpose,
    /** 영수증으로 표시한 첨부 id */
    receiptIds,
    needsEntries: (text: string) => receiptsNeedEntries(text, attachments, receiptIds),
    /** 내역으로 읽을 사진(영속 저장용) */
    entryImages,
    /** 서버로 보낼 첨부 — 내역으로 읽을 사진·PDF와, 영수증으로 읽을 장(사진 + PDF의 페이지, 올린 순서) */
    payload: {
      images: entryImages.map((image) => image.dataUrl),
      pdfs: entries.flatMap((a) => (a.kind === 'pdf' ? [{ name: a.name, pages: a.pages }] : [])),
      receiptImages: receipts.flatMap((a) => (a.kind === 'pdf' ? a.pages : [a.dataUrl])),
    },
    clear: () => setMarked([]),
  };
}
