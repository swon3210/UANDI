'use client';

import { useImperativeHandle, useRef, type Ref } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowUp, Loader2, Paperclip, PencilLine } from 'lucide-react';
import { Button, Textarea } from '@uandi/ui';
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
  /** 금액·카테고리 직접 입력 폼 열기 */
  onManualEntry: () => void;
  /** 첨부를 처리하는 중(압축·PDF 렌더링) */
  processingFiles?: boolean;
  /** 말랑이가 답하는 중 — 전송을 막는다 */
  responding?: boolean;
  /** 첨부 상한에 닿았는지 */
  attachDisabled?: boolean;
  maxLength?: number;
  ref?: Ref<ChatComposerHandle>;
};

/**
 * 대화 입력창. 텍스트 + 첨부(사진·PDF) + 전송, 그리고 수동 입력 폼으로 가는 버튼.
 * Enter로 보내고 Shift+Enter로 줄을 바꾼다.
 */
export function ChatComposer({
  value,
  onChange,
  onSubmit,
  attachments,
  onAttachFiles,
  onRemoveAttachment,
  onManualEntry,
  processingFiles = false,
  responding = false,
  attachDisabled = false,
  maxLength,
  ref,
}: ChatComposerProps) {
  const t = useTranslations('cashbook.assistant.composer');
  const tParse = useTranslations('cashbook.aiParse');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    focus: () => textareaRef.current?.focus(),
    openFilePicker: () => fileInputRef.current?.click(),
  }));

  const hasInput = value.trim().length > 0 || attachments.length > 0;
  const canSubmit = hasInput && !responding && !processingFiles;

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
          disabled={responding || processingFiles || attachDisabled}
          onClick={() => fileInputRef.current?.click()}
          data-testid="assistant-attach"
        >
          {processingFiles ? <Loader2 className="animate-spin" /> : <Paperclip />}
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
          aria-label={responding ? t('responding') : t('send')}
          className="size-9 shrink-0 rounded-full"
          disabled={!canSubmit}
          onClick={onSubmit}
          data-testid="assistant-send"
        >
          {responding ? <Loader2 className="animate-spin" /> : <ArrowUp />}
        </Button>
      </div>

      <div className="flex justify-center">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs text-muted-foreground"
          onClick={onManualEntry}
          data-testid="assistant-manual-entry"
        >
          <PencilLine aria-hidden />
          {t('manualEntry')}
        </Button>
      </div>
    </div>
  );
}
