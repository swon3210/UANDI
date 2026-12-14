'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { parseReceipt, toParseCategories, type ParseReceiptResult } from '@/services/ai';
import type { CashbookCategory, CashbookEntryType } from '@/types';
import { compressAndEncode } from '@/utils/image-compress';
import { useAiErrorMessage } from './useAiErrorMessage';

type ReadReceiptInput = {
  file: File;
  /** 나눌 내역의 구분 — 이 구분의 카테고리에서만 고른다 */
  type: CashbookEntryType;
  categories: CashbookCategory[];
  /** 나눌 내역의 메모(가맹점 이름 등) */
  description?: string;
};

/**
 * 영수증 사진 1장의 품목을 읽는다(내역 나누기 시트 — docs/pages/inner/cashbook-split.md 「2단계」).
 * 품목을 찾지 못했거나 실패하면 토스트로 알리고 null을 돌려준다 — 시트는 입력해 둔 줄을 그대로 둔다.
 */
export function useReadReceipt() {
  const t = useTranslations('cashbook.toasts');
  const aiErrorMessage = useAiErrorMessage();
  const mutation = useMutation({
    mutationFn: async ({ file, type, categories, description }: ReadReceiptInput) => {
      const { dataUrl } = await compressAndEncode(file);
      return parseReceipt({
        image: dataUrl,
        type,
        categories: toParseCategories(categories.filter((c) => c.group === type)),
        ...(description ? { description: description.slice(0, 200) } : {}),
      });
    },
  });

  return async (input: ReadReceiptInput): Promise<ParseReceiptResult | null> => {
    try {
      const result = await mutation.mutateAsync(input);
      if (result.items.length === 0) {
        toast.error(t('receiptEmpty'));
        return null;
      }
      return result;
    } catch (error) {
      toast.error(aiErrorMessage(error, t('receiptFailed')));
      return null;
    }
  };
}
