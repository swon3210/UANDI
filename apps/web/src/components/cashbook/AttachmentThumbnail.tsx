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

/** 첨부를 무엇으로 읽을지 — 결제 내역(내역으로 추가) / 영수증(금액이 같은 결제를 품목별로 나눔) */
export type AttachmentPurpose = 'entries' | 'receipt';

const TEST_ID_PREFIX = 'ai-parse-thumbnail';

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
  /**
   * 이 첨부가 무엇인지(결제 내역 / 영수증). 넘기면 썸네일 아래에 종류를 고르는 버튼(메뉴)이 붙는다
   * — docs/pages/inner/cashbook-split.md 「3단계」. 사진·PDF 모두에 쓴다.
   */
  purpose?: AttachmentPurpose;
  onPurposeChange?: (purpose: AttachmentPurpose) => void;
};

/**
 * AI 파싱 입력의 첨부 1개 표시. 이미지는 썸네일, PDF는 같은 크기의 타일(아이콘 + 파일명)로 보여준다.
 * 둘 다 우상단 X로 제거할 수 있다.
 */
export function AttachmentThumbnail({
  kind,
  name,
  dataUrl,
  caption,
  index,
  onRemove,
  purpose,
  onPurposeChange,
}: AttachmentThumbnailProps) {
  const t = useTranslations('cashbook.aiParse');
  // 사진과 PDF의 폭을 맞춘다(종류 버튼이 붙으면 버튼 글자에 맞춰 조금 넓힌다)
  const widthClass = purpose ? 'w-[4.5rem]' : 'w-16';
  const thumbnail = (
    <div
      data-testid={`${TEST_ID_PREFIX}-${index}`}
      data-kind={kind}
      data-purpose={purpose}
      className={cn(
        'relative h-16 shrink-0 overflow-hidden rounded-md border border-border',
        purpose === 'receipt' && 'border-primary ring-1 ring-primary'
      )}
    >
      {kind === 'image' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={dataUrl} alt={name} className={cn('h-full object-cover', widthClass)} />
      ) : (
        <div
          className={cn(
            'flex h-full flex-col items-center justify-center gap-0.5 bg-muted px-1 text-muted-foreground',
            widthClass
          )}
        >
          <FileText size={18} />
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
        data-testid={`${TEST_ID_PREFIX}-remove-${index}`}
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
            data-testid={`${TEST_ID_PREFIX}-purpose-${index}`}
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
