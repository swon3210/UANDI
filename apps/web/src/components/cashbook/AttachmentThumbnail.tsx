'use client';

import { useTranslations } from 'next-intl';
import { Check, ChevronDown, FileText, ReceiptText, ScrollText, X } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  cn,
} from '@uandi/ui';

export type AttachmentKind = 'image' | 'pdf';

type AttachmentThumbnailProps = {
  kind: AttachmentKind;
  name: string;
  /** image일 때 미리보기 src. pdf는 사용하지 않는다. */
  dataUrl?: string;
  /** pdf일 때 파일명 아래 보조 정보(예: "3페이지") */
  caption?: string;
  /** 테스트 id·접근성 라벨에 쓰는 순번 */
  index: number;
  onRemove: () => void;
  testIdPrefix?: string;
  /**
   * 이 사진을 무엇에 쓸지(내역으로 읽기 / 나눌 영수증). 넘기면 썸네일 아래에 용도를 고르는 버튼(메뉴)이 붙는다
   * — docs/pages/inner/cashbook-split.md 「3단계」. PDF에는 쓰지 않는다.
   */
  purpose?: 'entries' | 'receipt';
  onPurposeChange?: (purpose: 'entries' | 'receipt') => void;
};

/**
 * AI 파싱 입력의 첨부 1개 표시. 이미지는 정사각 썸네일, PDF는 아이콘 + 파일명 칩으로 보여준다.
 * 둘 다 우상단 X로 제거할 수 있다.
 */
export function AttachmentThumbnail({
  kind,
  name,
  dataUrl,
  caption,
  index,
  onRemove,
  testIdPrefix = 'ai-parse-thumbnail',
  purpose,
  onPurposeChange,
}: AttachmentThumbnailProps) {
  const t = useTranslations('cashbook.aiParse');
  const thumbnail = (
    <div
      data-testid={`${testIdPrefix}-${index}`}
      data-kind={kind}
      data-purpose={purpose}
      className={cn(
        'relative h-16 shrink-0 overflow-hidden rounded-md border border-border',
        purpose === 'receipt' && 'border-primary ring-1 ring-primary'
      )}
    >
      {kind === 'image' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={dataUrl}
          alt={name}
          className={cn('h-full object-cover', purpose ? 'w-[4.5rem]' : 'w-16')}
        />
      ) : (
        <div className="flex h-full w-28 flex-col items-center justify-center gap-1 bg-muted px-2 text-muted-foreground">
          <FileText size={20} />
          <span
            className="w-full truncate text-center text-[10px] leading-tight text-foreground"
            title={name}
          >
            {name}
          </span>
          {caption && <span className="text-[10px] leading-none">{caption}</span>}
        </div>
      )}
      <button
        type="button"
        data-testid={`${testIdPrefix}-remove-${index}`}
        aria-label={t('remove', { name })}
        onClick={onRemove}
        className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-background/90 text-foreground shadow hover:bg-background"
      >
        <X size={12} />
      </button>
    </div>
  );
  if (!purpose || !onPurposeChange) return thumbnail;
  const options = [
    {
      value: 'entries',
      icon: ScrollText,
      title: t('purposeEntriesTitle'),
      description: t('purposeEntriesDescription'),
    },
    {
      value: 'receipt',
      icon: ReceiptText,
      title: t('purposeReceiptTitle'),
      description: t('purposeReceiptDescription'),
    },
  ] as const;
  return (
    <div className="flex shrink-0 flex-col items-stretch gap-1">
      {thumbnail}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant={purpose === 'receipt' ? 'default' : 'outline'}
            data-testid={`${testIdPrefix}-purpose-${index}`}
            aria-label={t('purposeToggle', { name })}
            className="h-6 gap-0 rounded-full px-1.5 text-[11px] font-medium"
          >
            {purpose === 'receipt' ? t('purposeReceipt') : t('purposeEntries')}
            <ChevronDown className="!size-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          {options.map((option) => (
            <DropdownMenuItem
              key={option.value}
              data-testid={`attachment-purpose-${option.value}`}
              onSelect={() => onPurposeChange(option.value)}
              className="items-start gap-2 py-2"
            >
              <option.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{option.title}</span>
                <span className="block text-xs leading-relaxed text-muted-foreground break-keep">
                  {option.description}
                </span>
              </span>
              {purpose === option.value && (
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
