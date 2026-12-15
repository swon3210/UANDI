'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Sparkles, Loader2, ArrowUp, Paperclip, Plus, ReceiptText } from 'lucide-react';
import { Textarea, Button, cn } from '@uandi/ui';
import { MAX_PARSE_TEXT_LENGTH } from '@/lib/ai/parse-entries-core';
import { MAX_RECEIPT_IMAGES } from '@/lib/ai/parse-receipt-core';
import {
  AI_NO_ENTRIES,
  type ParsedEntry,
  type ParseCategoryInput,
  type ParseReceiptResult,
} from '@/services/ai';
import { AttachmentThumbnail } from './AttachmentThumbnail';
import { useAiErrorMessage } from '@/hooks/useAiErrorMessage';
import { MAX_PAYLOAD_CHARS, useParseAttachments } from '@/hooks/useParseAttachments';
import { useReceiptAttachments } from '@/hooks/useReceiptAttachments';

/** parseFn이 돌려주는 파싱 결과. entries 외의 값은 이 컴포넌트가 사용자에게 알린다. */
export type AiParseOutcome = {
  entries: ParsedEntry[];
  /** 읽지 못한 첨부(이미지·PDF 페이지) 수 */
  failedCount?: number;
  /** 첨부 전체 수 */
  totalCount?: number;
  /** 고른 내역 종류와 첨부 이미지가 다르다고 판단됐는지 */
  imageKindMismatch?: boolean;
  /** 나눌 영수증에서 읽은 품목(1개 이상 읽었을 때만) */
  receipt?: ParseReceiptResult;
  /** 나눌 영수증을 보냈을 때만: 품목을 읽었는지, 없었는지, 호출이 실패했는지 */
  receiptStatus?: 'read' | 'empty' | 'failed';
};

/** 이용내역서 PDF 1개 — 페이지별 렌더링 이미지 묶음 */
export type PdfAttachment = {
  name: string;
  pages: string[];
};

type AiParseInputProps = {
  /** 내역을 1건 이상 찾았을 때만 호출된다. 하나도 못 찾으면 입력을 남긴 채 안내만 한다. */
  /** 두 번째 인자는 파싱에 쓴 입력 문장 — 미리보기를 취소했을 때 입력을 되살리는 데 쓴다 */
  /** hasAttachments: 사진·PDF를 함께 보냈는지 — 첨부에는 거래 날짜가 찍혀 있어 날짜를 덮어쓰면 안 된다 */
  /** receipt: 나눌 영수증 칸에 올린 사진에서 읽은 품목 — 미리보기가 어느 내역에 쓸지 정한다 */
  onParsed: (
    results: ParsedEntry[],
    inputText: string,
    hasAttachments: boolean,
    receipt?: ParseReceiptResult
  ) => void;
  /** 입력창을 미리 채울 문장 (미리보기에서 취소하고 돌아왔을 때) */
  initialText?: string;
  categories: ParseCategoryInput[];
  parseFn: (
    text: string,
    categories: ParseCategoryInput[],
    images?: string[],
    pdfs?: PdfAttachment[],
    /** 나눌 영수증 칸의 사진(`receiptZone`일 때만 온다) */
    receiptImages?: string[]
  ) => Promise<AiParseOutcome>;
  /**
   * 내역을 나누는 데 쓸 영수증·주문 내역을 올리는 칸을 따로 둔다(한 결제, 최대 5장)
   * — docs/pages/inner/cashbook-split.md 「3단계」. parseFn이 receiptImages를 서버로 넘겨야 한다.
   */
  receiptZone?: boolean;
  /**
   * 첨부 이미지를 영속 저장해야 하는 경우(예: 월 결산) 전달한다.
   * 압축된 파일과 함께 콜백되며, 상위에서 Storage 업로드를 담당한다. PDF는 대상이 아니다.
   * 미전달 시 기존 동작(이미지는 파싱 후 폐기)을 유지한다.
   */
  onImagePersist?: (img: { id: string; dataUrl: string; name: string; file: File }) => void;
  /**
   * 텍스트·첨부 입력이 없는 상태로 제출 버튼을 누르면 호출된다.
   * 전달 시 제출 버튼은 빈 입력에서도 활성화되며, AI 파싱 대신 이 콜백(예: 직접 입력 폼 열기)을 실행한다.
   * 미전달 시 기존 동작(빈 입력이면 제출 비활성화)을 유지한다.
   */
  onEmptySubmit?: () => void;
  /**
   * 텍스트영역에 추가할 클래스. 스크롤 시트 안에서는 포커스 링이 잘리지 않도록
   * inset 링(`focus-visible:ring-inset focus-visible:ring-offset-0`)을 전달한다.
   */
  textareaClassName?: string;
};

export function AiParseInput({
  onParsed,
  categories,
  parseFn,
  onImagePersist,
  onEmptySubmit,
  textareaClassName,
  initialText = '',
  receiptZone = false,
}: AiParseInputProps) {
  const t = useTranslations('cashbook.aiParse');
  const aiErrorMessage = useAiErrorMessage();
  const [text, setText] = useState(initialText);
  const {
    attachments,
    images,
    pdfs,
    isProcessing: isProcessingFiles,
    isFull,
    payloadChars,
    addFiles,
    remove: handleRemoveAttachment,
    clear: clearAttachments,
  } = useParseAttachments();
  const receiptFiles = useReceiptAttachments();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const receiptInputRef = useRef<HTMLInputElement>(null);

  const mutation = useMutation({
    mutationFn: async (input: {
      text: string;
      images: string[];
      pdfs: PdfAttachment[];
      receiptImages: string[];
    }) => {
      const outcome = await parseFn(
        input.text,
        categories,
        input.images.length > 0 ? input.images : undefined,
        input.pdfs.length > 0 ? input.pdfs : undefined,
        input.receiptImages.length > 0 ? input.receiptImages : undefined
      );
      // 거래를 하나도 못 찾았으면 실패로 다뤄 입력을 그대로 남긴다(빈 미리보기를 열지 않는다)
      if (outcome.entries.length === 0) throw new Error(AI_NO_ENTRIES);
      return outcome;
    },
    onSuccess: (outcome, input) => {
      if ((outcome.failedCount ?? 0) > 0) {
        toast.warning(
          t('partialFailure', { total: outcome.totalCount ?? 0, failed: outcome.failedCount ?? 0 })
        );
      }
      if (outcome.imageKindMismatch) toast.warning(t('kindMismatch'));
      if (outcome.receiptStatus === 'empty' || outcome.receiptStatus === 'failed') {
        toast.warning(t('receiptUnread'));
      }
      onParsed(
        outcome.entries,
        input.text,
        input.images.length > 0 || input.pdfs.length > 0,
        outcome.receipt
      );
      setText('');
      clearAttachments();
      receiptFiles.clear();
    },
  });

  const handleSubmit = () => {
    if (mutation.isPending || isProcessingFiles || receiptFiles.isProcessing) return;
    if (!text.trim() && attachments.length === 0 && receiptFiles.receipts.length > 0) {
      // 나눌 영수증만으로는 내역을 만들지 않는다
      toast.error(t('receiptOnly'));
      return;
    }
    if (!text.trim() && attachments.length === 0) {
      // 입력이 없으면 AI 파싱 대신 직접 입력 폼을 연다(전달된 경우).
      onEmptySubmit?.();
      return;
    }
    if (text.trim().length > MAX_PARSE_TEXT_LENGTH) {
      toast.error(t('textTooLong', { max: MAX_PARSE_TEXT_LENGTH }));
      return;
    }
    if (payloadChars + receiptFiles.payloadChars > MAX_PAYLOAD_CHARS) {
      toast.error(t('payloadTooLarge'));
      return;
    }
    // 영속 저장이 필요한 경우(월 결산): 제출 시점에 첨부 이미지를 업로드한다
    if (onImagePersist) {
      for (const img of images) onImagePersist(img);
    }
    mutation.mutate({
      text: text.trim(),
      images: images.map((img) => img.dataUrl),
      pdfs: pdfs.map((pdf) => ({ name: pdf.name, pages: pdf.pages })),
      receiptImages: receiptFiles.receipts.map((r) => r.dataUrl),
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const selected = Array.from(input.files ?? []);
    await addFiles(selected);
    input.value = '';
  };

  const handleReceiptSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const selected = Array.from(input.files ?? []);
    input.value = '';
    await receiptFiles.addFiles(selected);
  };

  const hasInput =
    text.trim().length > 0 || attachments.length > 0 || receiptFiles.receipts.length > 0;
  // onEmptySubmit이 있으면 빈 입력에서도 버튼을 활성화(폼 열기 용도).
  const canSubmit =
    !mutation.isPending &&
    !isProcessingFiles &&
    !receiptFiles.isProcessing &&
    (hasInput || !!onEmptySubmit);
  const isEmptyAddMode = !hasInput && !!onEmptySubmit;

  return (
    <div className="space-y-2">
      {attachments.length > 0 && (
        <div className="flex gap-2 overflow-x-auto py-1">
          {attachments.map((attachment, index) =>
            attachment.kind === 'image' ? (
              <AttachmentThumbnail
                key={attachment.id}
                kind="image"
                name={attachment.name}
                dataUrl={attachment.dataUrl}
                index={index}
                onRemove={() => handleRemoveAttachment(attachment.id)}
              />
            ) : (
              <AttachmentThumbnail
                key={attachment.id}
                kind="pdf"
                name={attachment.name}
                caption={t('pages', { count: attachment.pages.length })}
                index={index}
                onRemove={() => handleRemoveAttachment(attachment.id)}
              />
            )
          )}
        </div>
      )}

      <div className="relative rounded-md border border-input bg-background transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
        <Sparkles
          size={16}
          className="pointer-events-none absolute left-3 top-3 text-muted-foreground"
        />
        <Textarea
          data-testid="ai-parse-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('placeholder')}
          className={cn(
            'min-h-[100px] max-h-40 resize-none border-0 bg-transparent pb-12 pl-9 pr-3 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0',
            textareaClassName
          )}
          rows={1}
          disabled={mutation.isPending}
        />
        <input
          ref={fileInputRef}
          data-testid="ai-parse-file-input"
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="hidden"
          onChange={handleFileSelect}
        />
        <div className="absolute bottom-2 right-2 flex items-center gap-1">
          <Button
            type="button"
            data-testid="ai-parse-attach"
            variant="ghost"
            size="icon"
            aria-label={t('attach')}
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            disabled={mutation.isPending || isProcessingFiles || isFull}
            onClick={() => fileInputRef.current?.click()}
          >
            {isProcessingFiles ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Paperclip size={16} />
            )}
          </Button>
          <Button
            data-testid="ai-parse-submit"
            size="icon"
            className="h-8 w-8 rounded-full"
            onClick={handleSubmit}
            disabled={!canSubmit}
            aria-label={isEmptyAddMode ? t('manualInput') : t('parse')}
          >
            {mutation.isPending ? (
              <Loader2 size={16} className="animate-spin" />
            ) : isEmptyAddMode ? (
              <Plus size={16} />
            ) : (
              <ArrowUp size={16} />
            )}
          </Button>
        </div>
      </div>
      {receiptZone && (
        <div className="space-y-1.5">
          {receiptFiles.receipts.length > 0 && (
            <div
              data-testid="ai-parse-receipt-strip"
              className="rounded-md bg-muted/60 px-2 py-1.5"
            >
              <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                {t('receiptStripLabel')}
              </p>
              <div className="flex gap-2 overflow-x-auto py-0.5">
                {receiptFiles.receipts.map((receipt, index) => (
                  <AttachmentThumbnail
                    key={receipt.id}
                    kind="image"
                    name={receipt.name}
                    dataUrl={receipt.dataUrl}
                    index={index}
                    testIdPrefix="ai-parse-receipt-thumbnail"
                    onRemove={() => receiptFiles.remove(receipt.id)}
                  />
                ))}
              </div>
            </div>
          )}
          <input
            ref={receiptInputRef}
            data-testid="ai-parse-receipt-file-input"
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleReceiptSelect}
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Button
              type="button"
              data-testid="ai-parse-receipt-attach"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={mutation.isPending || receiptFiles.isProcessing || receiptFiles.isFull}
              onClick={() => receiptInputRef.current?.click()}
            >
              {receiptFiles.isProcessing ? (
                <Loader2 size={14} className="mr-1.5 animate-spin" />
              ) : (
                <ReceiptText size={14} className="mr-1.5" />
              )}
              {t('receiptAttach')}
            </Button>
            <span className="text-[11px] text-muted-foreground">
              {t('receiptHint', { max: MAX_RECEIPT_IMAGES })}
            </span>
          </div>
        </div>
      )}
      {mutation.error &&
        (mutation.error.message === AI_NO_ENTRIES ? (
          <p data-testid="ai-parse-empty" className="text-xs text-muted-foreground">
            {t('noEntries')}
          </p>
        ) : (
          <p className="text-xs text-destructive">{aiErrorMessage(mutation.error, t('failed'))}</p>
        ))}
    </div>
  );
}
