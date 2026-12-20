'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { MAX_RECEIPT_IMAGES } from '@/lib/ai/parse-receipt-core';
import { MAX_PAYLOAD_CHARS } from '@/hooks/useParseAttachments';
import { parseReceipt, toParseCategories, type ParseReceiptResult } from '@/services/ai';
import type { CashbookCategory, CashbookEntryType } from '@/types';
import { compressAndEncode } from '@/utils/image-compress';
import { useAiErrorMessage } from './useAiErrorMessage';

/** 압축해도 요청 본문 한도(`MAX_PAYLOAD_CHARS`)를 넘는다 — 서버로 보내지 않는다 */
class ReceiptPayloadTooLarge extends Error {}

type ReadReceiptInput = {
  /** 같은 결제 한 건을 찍은 사진들(긴 주문 내역을 나눠 캡처한 스크린샷 등) */
  files: File[];
  /** 나눌 내역의 구분 — 이 구분의 카테고리에서만 고른다 */
  type: CashbookEntryType;
  categories: CashbookCategory[];
  /** 나눌 내역의 메모(가맹점 이름 등) */
  description?: string;
};

/**
 * 영수증 사진(1~`MAX_RECEIPT_IMAGES`장)의 품목을 읽는다(내역 나누기 시트 — docs/pages/inner/cashbook-split.md 「2단계」).
 * 사진이 너무 많거나, 품목을 찾지 못했거나, 실패하면 토스트로 알리고 null을 돌려준다 — 시트는 입력해 둔 줄을 그대로 둔다.
 */
export function useReadReceipt() {
  const t = useTranslations('cashbook.toasts');
  const tParse = useTranslations('cashbook.aiParse');
  const aiErrorMessage = useAiErrorMessage();
  const mutation = useMutation({
    mutationFn: async ({ files, type, categories, description }: ReadReceiptInput) => {
      const encoded = await Promise.all(files.map((file) => compressAndEncode(file)));
      const chars = encoded.reduce((sum, image) => sum + image.dataUrl.length, 0);
      if (chars > MAX_PAYLOAD_CHARS) throw new ReceiptPayloadTooLarge();
      return parseReceipt({
        images: encoded.map((image) => image.dataUrl),
        type,
        categories: toParseCategories(categories.filter((c) => c.group === type)),
        ...(description ? { description: description.slice(0, 200) } : {}),
      });
    },
  });

  return async (input: ReadReceiptInput): Promise<ParseReceiptResult | null> => {
    if (input.files.length > MAX_RECEIPT_IMAGES) {
      toast.error(t('receiptTooMany', { max: MAX_RECEIPT_IMAGES }));
      return null;
    }
    try {
      const result = await mutation.mutateAsync(input);
      if (result.items.length === 0) {
        toast.error(t('receiptEmpty'));
        return null;
      }
      return result;
    } catch (error) {
      if (error instanceof ReceiptPayloadTooLarge) {
        toast.error(tParse('payloadTooLarge'));
        return null;
      }
      toast.error(aiErrorMessage(error, t('receiptFailed')));
      return null;
    }
  };
}
