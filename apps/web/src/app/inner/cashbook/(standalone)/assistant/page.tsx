'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useAtomValue } from 'jotai';
import { overlay } from 'overlay-kit';
import { toast } from 'sonner';
import { Header, Sheet } from '@uandi/ui';
import { EntryForm } from '@/components/cashbook/EntryForm';
import { openSplitAdjustSheet } from '@/components/cashbook/openSplitAdjustSheet';
import { AssistantThread } from '@/components/cashbook/assistant/AssistantThread';
import {
  ChatComposer,
  type ChatComposerHandle,
} from '@/components/cashbook/assistant/ChatComposer';
import type {
  AssistantCardAction,
  SuggestionKey,
} from '@/components/cashbook/assistant/assistant-types';
import { BackButton } from '@/components/shell/BackButton';
import { useAssistant } from '@/hooks/useAssistant';
import { useAddEntry } from '@/hooks/useCashbook';
import { useCashbookCategories } from '@/hooks/useCashbookCategories';
import { useCurrency } from '@/hooks/useCurrency';
import { useReadReceipt } from '@/hooks/useReadReceipt';
import {
  MAX_ATTACHMENTS,
  MAX_PAYLOAD_CHARS,
  MAX_PDF_FILES,
  useParseAttachments,
} from '@/hooks/useParseAttachments';
import { useReceiptAttachments } from '@/hooks/useReceiptAttachments';
import { MAX_RECEIPT_IMAGES } from '@/lib/ai/parse-receipt-core';
import { MAX_PDF_PAGES_PER_REQUEST } from '@/lib/ai/parse-entries-core';
import { ASSISTANT_MESSAGE_MAX } from '@/lib/assistant/protocol';
import { findCard, assistantStateAtom } from '@/stores/assistant.store';
import { userAtom } from '@/stores/auth.store';
import type { NewCashbookEntry } from '@/types';

const ATTACH_LIMITS = {
  files: MAX_ATTACHMENTS,
  pdfs: MAX_PDF_FILES,
  pages: MAX_PDF_PAGES_PER_REQUEST,
};

type EntryPrefill = {
  type: NewCashbookEntry['type'];
  amount: number;
  category: string;
  description: string;
  date: string;
};

/**
 * 말랑이 대화 — 가계부 + 버튼의 도착지 (docs/pages/inner/cashbook-assistant.md).
 * 화면 조립만 한다: 대화의 동작은 `useAssistant`, 첨부 처리는 `useParseAttachments`가 맡는다.
 */
export default function CashbookAssistantPage() {
  const t = useTranslations('cashbook.assistant');
  const tParse = useTranslations('cashbook.aiParse');
  const tSplit = useTranslations('cashbook.split');
  const tParsed = useTranslations('cashbook.parsed');
  const currency = useCurrency();
  const readReceipt = useReadReceipt();
  const user = useAtomValue(userAtom);
  const uid = user?.uid ?? null;
  const coupleId = user?.coupleId ?? null;
  const assistantState = useAtomValue(assistantStateAtom);

  const { data: categories } = useCashbookCategories(coupleId);
  const addEntry = useAddEntry(coupleId, 'assistant');
  const assistant = useAssistant({ uid, coupleId });
  const files = useParseAttachments();
  const receiptFiles = useReceiptAttachments();

  const [text, setText] = useState('');
  const composerRef = useRef<ChatComposerHandle>(null);

  /** 수동 입력 폼(기존 EntryForm). 새 내역이면 prefill 없이, 카드의 내역 수정이면 그 값으로 연다. */
  const openEntryForm = (options: {
    prefill?: EntryPrefill;
    onSubmit: (data: NewCashbookEntry) => void;
    /** 확인 카드의 내역이면 저장 전에 나눌 수 있다 */
    onSplit?: () => void;
  }) => {
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <EntryForm
          categories={categories ?? []}
          coupleId={coupleId}
          createdBy={uid ?? ''}
          prefill={options.prefill}
          onSubmit={options.onSubmit}
          onSplit={options.onSplit}
          onClose={() => {
            close();
            setTimeout(unmount, 300);
          }}
        />
      </Sheet>
    ));
  };

  // 말랑이가 답하지 못했을 때(한도 초과·오류)의 안내에서만 연다
  const openManualEntry = () => openEntryForm({ onSubmit: (data) => addEntry.mutate(data) });

  const handleSubmit = () => {
    if (files.isProcessing || receiptFiles.isProcessing) return;
    const message = text.trim();
    if (!message && files.attachments.length === 0) {
      // 나눌 영수증만으로는 내역을 만들지 않는다
      if (receiptFiles.receipts.length > 0) toast.info(tParse('receiptOnly'));
      return;
    }
    if (message.length > ASSISTANT_MESSAGE_MAX) {
      toast.error(tParse('textTooLong', { max: ASSISTANT_MESSAGE_MAX }));
      return;
    }
    if (files.payloadChars + receiptFiles.payloadChars > MAX_PAYLOAD_CHARS) {
      toast.error(tParse('payloadTooLarge'));
      return;
    }
    // 원본(이미지·PDF 쪽)은 전송에만 쓰고, 대화에는 이름·종류만 남긴다
    void assistant.send(message, {
      images: files.images.map((image) => image.dataUrl),
      pdfs: files.pdfs.map((pdf) => ({ name: pdf.name, pages: pdf.pages })),
      receiptImages: receiptFiles.receipts.map((receipt) => receipt.dataUrl),
      records: files.attachments.map((a) =>
        a.kind === 'pdf'
          ? { id: a.id, kind: 'pdf', name: a.name, pageCount: a.pages.length }
          : { id: a.id, kind: 'image', name: a.name }
      ),
    });
    setText('');
    files.clear();
    receiptFiles.clear();
  };

  const handleSuggestion = (key: SuggestionKey) => {
    switch (key) {
      case 'addEntry':
        composerRef.current?.focus();
        return;
      case 'attachPhoto':
      case 'attachFile':
        composerRef.current?.openFilePicker();
        return;
      case 'viewThisMonth':
        void assistant.send(t('prompts.viewThisMonth'));
        return;
      case 'setBudget':
        void assistant.send(t('prompts.setBudget'));
        return;
      case 'howToAttach':
        assistant.showAttachGuide(t('prompts.howToAttach'));
        return;
    }
  };

  /** 확인 카드의 내역을 나누기 시트로 나누거나 고친다(카드의 값만 바뀐다). */
  const openCardSplit = (messageId: string, cardId: string, index: number) => {
    const card = uid ? findCard(assistantState, uid, messageId, cardId) : null;
    const entry = card?.kind === 'entryProposal' ? card.entries[index] : null;
    if (!entry) return;
    openSplitAdjustSheet({
      entry,
      categories: categories ?? [],
      currency,
      submitLabel: tSplit('apply'),
      onReadReceipt: (files) =>
        readReceipt({
          files,
          type: entry.type,
          categories: categories ?? [],
          description: entry.description,
        }),
      onChange: (split) => assistant.applyEntrySplit(messageId, cardId, index, split),
    });
  };

  const handleCardAction = (messageId: string, cardId: string, action: AssistantCardAction) => {
    if (action.type === 'editSplit') {
      // 나눠진 내역의 조각 줄을 누르면 나누기 시트로 고친다
      openCardSplit(messageId, cardId, action.index);
      return;
    }
    if (action.type === 'applyReceipt') {
      if (!assistant.applyPendingReceipt(messageId, cardId, action.index)) {
        toast.error(tParsed('receiptCannotSplit'));
      }
      return;
    }
    if (action.type === 'dismissReceipt') {
      assistant.dismissPendingReceipt(messageId, cardId);
      return;
    }
    if (action.type !== 'editEntry') {
      void assistant.handleCardAction(messageId, cardId, action);
      return;
    }
    // 내역 줄을 누르면 수동 입력 폼으로 고친다(저장 카드는 저장된 내역까지, 확인 카드는 카드의 값만)
    const card = uid ? findCard(assistantState, uid, messageId, cardId) : null;
    if (card?.kind !== 'savedEntries' && card?.kind !== 'entryProposal') return;
    const entry = card.entries[action.index];
    if (!entry) return;
    openEntryForm({
      prefill: {
        type: entry.type,
        amount: entry.amount,
        category: entry.category,
        description: entry.description,
        date: entry.date,
      },
      onSubmit: (data) => void assistant.applyEntryEdit(messageId, cardId, action.index, data),
      // 아직 저장하지 않은 확인 카드만 — 저장된 내역은 내역 화면에서 나눈다
      ...(card.kind === 'entryProposal'
        ? { onSplit: () => openCardSplit(messageId, cardId, action.index) }
        : {}),
    });
  };

  return (
    <div
      data-testid="assistant-page"
      className="flex h-dvh flex-col"
      // 가상 키보드가 뜨면 입력창이 가려지지 않게 그만큼 올린다(KeyboardInsetSync)
      style={{ paddingBottom: 'var(--keyboard-inset, 0px)' }}
    >
      <Header data-testid="assistant-header" title={t('title')} leftSlot={<BackButton />} />

      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-md px-4 py-4">
          <AssistantThread
            messages={assistant.messages}
            categories={categories ?? []}
            onCardAction={handleCardAction}
            onSelectSuggestion={handleSuggestion}
            onManualEntry={openManualEntry}
            onRetry={(messageId) => void assistant.retry(messageId)}
            attachLimits={ATTACH_LIMITS}
          />
        </div>
      </main>

      <div className="border-t border-border bg-background">
        <div className="mx-auto w-full max-w-md px-4 pb-[max(0.75rem,var(--safe-bottom))] pt-2">
          <ChatComposer
            ref={composerRef}
            value={text}
            onChange={setText}
            onSubmit={handleSubmit}
            attachments={files.attachments.map((a) =>
              a.kind === 'pdf'
                ? { id: a.id, kind: 'pdf', name: a.name, pageCount: a.pages.length }
                : { id: a.id, kind: 'image', name: a.name, dataUrl: a.dataUrl }
            )}
            onAttachFiles={(selected) => void files.addFiles(selected)}
            onRemoveAttachment={files.remove}
            processingFiles={files.isProcessing}
            attachDisabled={files.isFull}
            maxLength={ASSISTANT_MESSAGE_MAX}
            receiptZone={{
              receipts: receiptFiles.receipts,
              max: MAX_RECEIPT_IMAGES,
              onAddFiles: (selected) => void receiptFiles.addFiles(selected),
              onRemove: receiptFiles.remove,
              processing: receiptFiles.isProcessing,
              full: receiptFiles.isFull,
            }}
          />
        </div>
      </div>
    </div>
  );
}
