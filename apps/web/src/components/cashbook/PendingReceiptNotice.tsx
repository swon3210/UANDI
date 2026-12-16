'use client';

import { useTranslations } from 'next-intl';
import { ReceiptText } from 'lucide-react';
import { Button, cn } from '@uandi/ui';
import { formatCurrency } from '@/utils/currency';
import type { SplitReceipt } from '@/utils/split-entry';

type PendingReceiptNoticeProps = {
  receipt: SplitReceipt;
  onDismiss: () => void;
  /** `{prefix}-pick`(안내 상자), `{prefix}-dismiss`(쓰지 않기 버튼) */
  testIdPrefix: string;
  className?: string;
};

/**
 * 올린 영수증을 어느 내역에 쓸지 정하지 못했을 때의 안내 — 사용자가 아래 내역에서 고르거나 쓰지 않는다
 * (docs/pages/inner/cashbook-split.md 「3단계」). 미리보기 시트와 말랑이 확인 카드가 함께 쓴다.
 */
export function PendingReceiptNotice({
  receipt,
  onDismiss,
  testIdPrefix,
  className,
}: PendingReceiptNoticeProps) {
  const t = useTranslations('cashbook.parsed');
  return (
    <div
      data-testid={`${testIdPrefix}-pick`}
      className={cn(
        'flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 text-xs text-foreground',
        className
      )}
    >
      <ReceiptText size={14} className="mt-0.5 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 break-keep">
        {receipt.foreignCurrency
          ? t('receiptPickForeign', { currency: receipt.foreignCurrency })
          : receipt.receiptTotal != null
            ? t('receiptPick', { total: formatCurrency(receipt.receiptTotal) })
            : t('receiptPickNoTotal')}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-testid={`${testIdPrefix}-dismiss`}
        className="-my-1 h-7 shrink-0 px-2 text-xs text-muted-foreground"
        onClick={onDismiss}
      >
        {t('receiptDismiss')}
      </Button>
    </div>
  );
}
