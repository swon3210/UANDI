'use client';

import { useTranslations } from 'next-intl';
import { ReceiptText } from 'lucide-react';
import { AttachmentThumbnail } from './AttachmentThumbnail';

type ReceiptStripProps = {
  receipts: { id: string; name: string; dataUrl: string }[];
  onRemove: (id: string) => void;
  /** 나눌 대상이 될 내역(글·내역 첨부)이 아직 없다 — 함께 올려 달라고 알린다 */
  needsEntries: boolean;
  /** 테스트 id 접두어. 줄은 `{prefix}-strip`, 썸네일은 `{prefix}-thumbnail-{n}` */
  testIdPrefix: string;
};

/**
 * 입력창 위에 놓는 "나눌 영수증" 줄. 내역을 읽을 첨부와 같은 자리(입력창 위)에 두되
 * 상자와 이름표로 구분한다 — docs/pages/inner/cashbook-split.md 「3단계」.
 * 영수증만으로는 보낼 수 없으므로, 내역이 없을 때는 그 사실을 줄 안에서 바로 알린다.
 */
export function ReceiptStrip({
  receipts,
  onRemove,
  needsEntries,
  testIdPrefix,
}: ReceiptStripProps) {
  const t = useTranslations('cashbook.aiParse');
  if (receipts.length === 0) return null;
  return (
    <div
      data-testid={`${testIdPrefix}-strip`}
      className="space-y-1.5 rounded-xl border border-dashed border-border bg-muted/40 px-2.5 py-2"
    >
      <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <ReceiptText size={14} />
        {t('receiptStripLabel')}
      </p>
      <div className="flex gap-2 overflow-x-auto">
        {receipts.map((receipt, index) => (
          <AttachmentThumbnail
            key={receipt.id}
            kind="image"
            name={receipt.name}
            dataUrl={receipt.dataUrl}
            index={index}
            testIdPrefix={`${testIdPrefix}-thumbnail`}
            onRemove={() => onRemove(receipt.id)}
          />
        ))}
      </div>
      {needsEntries && (
        <p
          data-testid={`${testIdPrefix}-needs-entries`}
          className="text-xs leading-relaxed text-foreground break-keep"
        >
          {t('receiptNeedsEntries')}
        </p>
      )}
    </div>
  );
}
