'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@uandi/ui';

type AttachmentPurposeHintProps = {
  /** 영수증만 있고 나눌 결제(글·결제 내역 첨부)가 없는지 — 있으면 안내 대신 무엇이 더 필요한지 알린다 */
  needsEntries: boolean;
  /** `{prefix}-purpose-hint` / `{prefix}-receipt-needs-entries` */
  testIdPrefix: string;
  className?: string;
};

/**
 * 첨부 아래의 한 줄 안내 — 첨부의 종류(결제 내역·영수증)를 바꿀 수 있다는 것,
 * 영수증만 올렸으면 나눌 결제가 필요하다는 것을 알린다(docs/pages/inner/cashbook-split.md 「3단계」).
 */
export function AttachmentPurposeHint({
  needsEntries,
  testIdPrefix,
  className,
}: AttachmentPurposeHintProps) {
  const t = useTranslations('cashbook.aiParse');
  return (
    <p
      data-testid={`${testIdPrefix}-${needsEntries ? 'receipt-needs-entries' : 'purpose-hint'}`}
      className={cn(
        'text-xs leading-relaxed break-keep',
        needsEntries ? 'text-foreground' : 'text-muted-foreground',
        className
      )}
    >
      {needsEntries ? t('receiptNeedsEntries') : t('purposeHint')}
    </p>
  );
}
