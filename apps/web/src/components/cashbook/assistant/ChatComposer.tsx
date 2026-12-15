'use client';

import { useImperativeHandle, useRef, type Ref } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowUp, Loader2, Paperclip } from 'lucide-react';
import { Button, Textarea } from '@uandi/ui';
import { openAttachPurposeSheet } from '../AttachPurposeSheet';
import { AttachmentThumbnail } from '../AttachmentThumbnail';

/** 입력창에 올려 둔(아직 보내지 않은) 첨부 */
export type ComposerAttachment = {
  id: string;
  kind: 'image' | 'pdf';
  name: string;
  /** 이미지 미리보기 */
  dataUrl?: string;
  /** PDF 쪽수 */
  pageCount?: number;
};

/** 바깥(제안 칩 등)에서 입력창을 조작할 때 쓰는 핸들 */
export type ChatComposerHandle = {
  focus: () => void;
  /** 첨부 버튼을 누른 것과 같다 — 영수증 칸이 있으면 용도 고르기 시트를 먼저 연다 */
  openFilePicker: () => void;
};

type ChatComposerProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  attachments: ComposerAttachment[];
  /** 파일을 고르면 호출된다. 압축·PDF 렌더링은 바깥에서 한다 */
  onAttachFiles: (files: File[]) => void;
  onRemoveAttachment: (id: string) => void;
  /** 첨부를 처리하는 중(압축·PDF 렌더링) */
  processingFiles?: boolean;
  /** 첨부 상한에 닿았는지 */
  attachDisabled?: boolean;
  maxLength?: number;
  /**
   * 나눌 영수증·주문 내역 칸(한 결제). 내역을 읽을 첨부와 따로 둔다
   * — docs/pages/inner/cashbook-split.md 「3단계」. 없으면 칸을 그리지 않는다.
   */
  receiptZone?: {
    receipts: { id: string; name: string; dataUrl: string }[];
    max: number;
    onAddFiles: (files: File[]) => void;
    onRemove: (id: string) => void;
    processing?: boolean;
    full?: boolean;
  };
  ref?: Ref<ChatComposerHandle>;
};

/**
 * 대화 입력창. 텍스트 + 첨부(사진·PDF) + 전송.
 * Enter로 보내고 Shift+Enter로 줄을 바꾼다.
 *
 * 말랑이가 답하는 중에도 보낼 수 있다(차례로 처리하는 것은 `useAssistant`의 일).
 * 전송 버튼을 눌러도 입력창의 포커스를 유지해, 이어서 적을 때 키보드가 내려가지 않게 한다.
 */
export function ChatComposer({
  value,
  onChange,
  onSubmit,
  attachments,
  onAttachFiles,
  onRemoveAttachment,
  processingFiles = false,
  attachDisabled = false,
  maxLength,
  receiptZone,
  ref,
}: ChatComposerProps) {
  const t = useTranslations('cashbook.assistant.composer');
  const tParse = useTranslations('cashbook.aiParse');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const receiptInputRef = useRef<HTMLInputElement>(null);

  const receiptCount = receiptZone?.receipts.length ?? 0;
  // 영수증만 올려도 보내기는 눌린다 — 바깥이 "내역도 함께 올려 달라"고 안내한다
  const hasInput = value.trim().length > 0 || attachments.length > 0 || receiptCount > 0;
  const canSubmit = hasInput && !processingFiles && !receiptZone?.processing;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSubmit) onSubmit();
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length > 0) onAttachFiles(files);
  };

  // 나눌 영수증도 받는 화면이면 무엇에 쓸 파일인지 먼저 고르게 한다
  const handleAttachClick = () => {
    if (!receiptZone) {
      fileInputRef.current?.click();
      return;
    }
    openAttachPurposeSheet({
      receiptMax: receiptZone.max,
      entriesDisabled: attachDisabled,
      receiptDisabled: !!receiptZone.full,
      onPick: (purpose) =>
        (purpose === 'receipt' ? receiptInputRef : fileInputRef).current?.click(),
    });
  };

  // 제안 칩·안내 버튼도 첨부 버튼과 같은 흐름(용도 고르기)을 탄다
  useImperativeHandle(ref, () => ({
    focus: () => textareaRef.current?.focus(),
    openFilePicker: handleAttachClick,
  }));

  const handleReceiptSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length > 0) receiptZone?.onAddFiles(files);
  };

  return (
    <div data-testid="assistant-composer" className="space-y-2">
      {attachments.length > 0 && (
        <div className="flex gap-2 overflow-x-auto py-1">
          {attachments.map((attachment, index) => (
            <AttachmentThumbnail
              key={attachment.id}
              kind={attachment.kind}
              name={attachment.name}
              dataUrl={attachment.dataUrl}
              caption={
                attachment.pageCount !== undefined
                  ? tParse('pages', { count: attachment.pageCount })
                  : undefined
              }
              index={index}
              onRemove={() => onRemoveAttachment(attachment.id)}
            />
          ))}
        </div>
      )}
      {attachments.length > 0 && (
        <p
          data-testid="assistant-attach-reassure"
          className="px-1 text-xs leading-relaxed text-muted-foreground break-keep"
        >
          {t('attachReassure')}
        </p>
      )}

      <div className="flex items-end gap-1 rounded-3xl border border-input bg-background p-1.5 transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
        <input
          ref={fileInputRef}
          data-testid="assistant-file-input"
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="hidden"
          onChange={handleFileSelect}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('attach')}
          className="size-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
          disabled={
            processingFiles ||
            !!receiptZone?.processing ||
            (attachDisabled && (!receiptZone || !!receiptZone.full))
          }
          onClick={handleAttachClick}
          data-testid="assistant-attach"
        >
          {processingFiles || receiptZone?.processing ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Paperclip />
          )}
        </Button>
        <Textarea
          ref={textareaRef}
          data-testid="assistant-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('placeholder')}
          aria-label={t('inputLabel')}
          maxLength={maxLength}
          rows={1}
          className="max-h-32 min-h-9 flex-1 resize-none border-0 bg-transparent px-1.5 py-2 shadow-none [field-sizing:content] focus-visible:ring-0 focus-visible:ring-offset-0"
        />
        <Button
          type="button"
          size="icon"
          aria-label={t('send')}
          className="size-9 shrink-0 rounded-full"
          disabled={!canSubmit}
          // 누르는 순간 포커스가 버튼으로 옮겨 가면 모바일 키보드가 내려간다
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onSubmit();
            textareaRef.current?.focus();
          }}
          data-testid="assistant-send"
        >
          <ArrowUp />
        </Button>
      </div>

      {receiptZone && (
        <div className="space-y-1.5">
          {receiptCount > 0 && (
            <div data-testid="assistant-receipt-strip" className="space-y-1">
              <p className="px-1 text-xs font-medium text-muted-foreground">
                {tParse('receiptStripLabel')}
              </p>
              <div className="flex gap-2 overflow-x-auto py-1">
                {receiptZone.receipts.map((receipt, index) => (
                  <AttachmentThumbnail
                    key={receipt.id}
                    kind="image"
                    name={receipt.name}
                    dataUrl={receipt.dataUrl}
                    index={index}
                    testIdPrefix="assistant-receipt-thumbnail"
                    onRemove={() => receiptZone.onRemove(receipt.id)}
                  />
                ))}
              </div>
            </div>
          )}
          <input
            ref={receiptInputRef}
            data-testid="assistant-receipt-file-input"
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleReceiptSelect}
          />
        </div>
      )}
    </div>
  );
}
