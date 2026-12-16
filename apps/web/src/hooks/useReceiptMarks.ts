'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { MAX_RECEIPT_IMAGES } from '@/lib/ai/parse-receipt-core';
import type { AttachedImage, AttachedPdf, ParseAttachment } from '@/hooks/useParseAttachments';

/** 이 첨부를 영수증으로 쓰면 읽게 되는 장수 — 사진은 1장, PDF는 페이지 수 */
const pageCount = (attachment: ParseAttachment) =>
  attachment.kind === 'pdf' ? attachment.pages.length : 1;

/**
 * 올린 첨부(사진·PDF) 가운데 "영수증"으로 쓸 것을 표시한다(한 결제, 합쳐서 최대 5장)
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

  const setPurpose = (id: string, purpose: 'entries' | 'receipt') => {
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

  return {
    receiptIds,
    /** 내역으로 읽을 사진 */
    entryImages: entries.filter((a): a is AttachedImage => a.kind === 'image'),
    /** 내역으로 읽을 PDF */
    entryPdfs: entries.filter((a): a is AttachedPdf => a.kind === 'pdf'),
    /** 영수증으로 읽을 장(사진 + PDF의 페이지)의 data URL, 올린 순서대로 */
    receiptPages: receipts.flatMap((a) => (a.kind === 'pdf' ? a.pages : [a.dataUrl])),
    setPurpose,
    clear: () => setMarked([]),
  };
}
