'use client';

import { useTranslations } from 'next-intl';
import { overlay } from 'overlay-kit';
import { ChevronRight, ReceiptText, ScrollText } from 'lucide-react';
import { Button, Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@uandi/ui';

export type AttachPurpose = 'entries' | 'receipt';

type AttachPurposeSheetProps = {
  /** 나눌 영수증으로 받을 수 있는 사진 수 */
  receiptMax: number;
  /** 내역을 읽을 첨부를 더 받을 수 없다(상한) */
  entriesDisabled?: boolean;
  /** 나눌 영수증을 더 받을 수 없다(상한) */
  receiptDisabled?: boolean;
  onPick: (purpose: AttachPurpose) => void;
};

/**
 * 파일을 올리기 전에 무엇에 쓸 파일인지 고르는 시트 — docs/pages/inner/cashbook-split.md 「3단계」.
 * 내역으로 읽을 파일(카드 명세서·이체 내역)과 한 결제를 나누는 데 쓸 영수증을 섞어 올리지 않게 한다.
 */
export function AttachPurposeSheet({
  receiptMax,
  entriesDisabled = false,
  receiptDisabled = false,
  onPick,
}: AttachPurposeSheetProps) {
  const t = useTranslations('cashbook.attachPurpose');
  const options = [
    {
      purpose: 'entries' as const,
      Icon: ScrollText,
      title: t('entriesTitle'),
      description: t('entriesDescription'),
      disabled: entriesDisabled,
    },
    {
      purpose: 'receipt' as const,
      Icon: ReceiptText,
      title: t('receiptTitle'),
      description: t('receiptDescription', { max: receiptMax }),
      disabled: receiptDisabled,
    },
  ];

  return (
    <SheetContent
      side="bottom"
      className="max-h-[90vh] rounded-t-[20px] outline-none"
      data-testid="attach-purpose-sheet"
      onOpenAutoFocus={(event) => event.preventDefault()}
    >
      <SheetHeader className="text-left">
        <SheetTitle>{t('title')}</SheetTitle>
        <SheetDescription>{t('description')}</SheetDescription>
      </SheetHeader>
      <div className="mt-4 space-y-2 pb-[max(0.5rem,var(--safe-bottom))]">
        {options.map(({ purpose, Icon, title, description, disabled }) => (
          <Button
            key={purpose}
            type="button"
            variant="outline"
            disabled={disabled}
            data-testid={`attach-purpose-${purpose}`}
            className="h-auto w-full justify-start gap-3 whitespace-normal rounded-xl px-3 py-3 text-left"
            onClick={() => onPick(purpose)}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Icon size={18} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{title}</span>
              <span className="mt-0.5 block text-xs font-normal leading-relaxed text-muted-foreground break-keep">
                {description}
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden />
          </Button>
        ))}
      </div>
    </SheetContent>
  );
}

/**
 * 용도 고르기 시트를 연다. 고르면 `onPick`을 **누른 그 자리에서** 부른 뒤 닫는다 —
 * 파일 선택 창은 사용자 동작 안에서 열어야 브라우저가 막지 않는다.
 */
export function openAttachPurposeSheet(
  options: Omit<AttachPurposeSheetProps, 'onPick'> & { onPick: (purpose: AttachPurpose) => void }
) {
  overlay.open(({ isOpen, close, unmount }) => {
    const closeSheet = () => {
      close();
      setTimeout(unmount, 300);
    };
    return (
      <Sheet open={isOpen} onOpenChange={(open) => !open && closeSheet()}>
        <AttachPurposeSheet
          {...options}
          onPick={(purpose) => {
            options.onPick(purpose);
            closeSheet();
          }}
        />
      </Sheet>
    );
  });
}
