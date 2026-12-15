'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { MAX_RECEIPT_IMAGES } from '@/lib/ai/parse-receipt-core';
import type { AttachedImage } from '@/hooks/useParseAttachments';

/**
 * 올린 사진 가운데 "나눌 영수증"으로 쓸 것을 표시한다(한 결제, 최대 5장)
 * — docs/pages/inner/cashbook-split.md 「3단계」. 첨부는 한 곳(`useParseAttachments`)에 모으고,
 * 올린 뒤에 썸네일의 버튼으로 용도를 바꾼다. 표시하지 않은 사진은 내역으로 읽는다.
 */
export function useReceiptMarks(images: AttachedImage[]) {
  const t = useTranslations('cashbook');
  const [marked, setMarked] = useState<string[]>([]);

  // 지운 첨부의 표시는 버린다
  const receiptIds = marked.filter((id) => images.some((image) => image.id === id));

  const setPurpose = (id: string, purpose: 'entries' | 'receipt') => {
    const isReceipt = receiptIds.includes(id);
    if (purpose === 'entries') {
      if (isReceipt) setMarked(receiptIds.filter((other) => other !== id));
      return;
    }
    if (isReceipt) return;
    if (receiptIds.length >= MAX_RECEIPT_IMAGES) {
      toast.warning(t('toasts.receiptMarkTooMany', { max: MAX_RECEIPT_IMAGES }));
      return;
    }
    setMarked([...receiptIds, id]);
  };

  return {
    receiptIds,
    /** 내역으로 읽을 사진 */
    entryImages: images.filter((image) => !receiptIds.includes(image.id)),
    /** 나눌 영수증으로 쓸 사진 */
    receiptImages: images.filter((image) => receiptIds.includes(image.id)),
    setPurpose,
    clear: () => setMarked([]),
  };
}
