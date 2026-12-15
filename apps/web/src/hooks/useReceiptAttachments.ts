'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { MAX_RECEIPT_IMAGES } from '@/lib/ai/parse-receipt-core';
import { compressAndEncode } from '@/utils/image-compress';

export type ReceiptAttachment = { id: string; dataUrl: string; name: string };

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 내역을 나누는 데 쓸 영수증·주문 내역 사진(한 결제, 최대 5장)을 관리한다
 * — docs/pages/inner/cashbook-split.md 「3단계」. 내역을 읽을 첨부(`useParseAttachments`)와는 따로 둔다.
 */
export function useReceiptAttachments() {
  const t = useTranslations('cashbook');
  const [receipts, setReceipts] = useState<ReceiptAttachment[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const addFiles = async (selected: File[]) => {
    const images = selected.filter((file) => file.type.startsWith('image/'));
    if (images.length === 0) return;
    const remaining = MAX_RECEIPT_IMAGES - receipts.length;
    if (images.length > remaining) {
      toast.warning(t('toasts.receiptTooMany', { max: MAX_RECEIPT_IMAGES }));
    }
    const accepted = images.slice(0, Math.max(remaining, 0));
    if (accepted.length === 0) return;

    setIsProcessing(true);
    try {
      const encoded = await Promise.all(
        accepted.map(async (file): Promise<ReceiptAttachment> => {
          const { dataUrl } = await compressAndEncode(file);
          return { id: newId(), dataUrl, name: file.name };
        })
      );
      setReceipts((prev) => [...prev, ...encoded]);
    } catch (err) {
      console.error('[useReceiptAttachments] processing failed:', err);
      toast.error(t('aiParse.attachFailed'));
    } finally {
      setIsProcessing(false);
    }
  };

  return {
    receipts,
    isProcessing,
    isFull: receipts.length >= MAX_RECEIPT_IMAGES,
    /** 지금 보냈을 때 요청에 더해지는 크기(문자 수) */
    payloadChars: receipts.reduce((sum, r) => sum + r.dataUrl.length, 0),
    addFiles,
    remove: (id: string) => setReceipts((prev) => prev.filter((r) => r.id !== id)),
    clear: () => setReceipts([]),
  };
}
