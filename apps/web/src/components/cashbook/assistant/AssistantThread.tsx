'use client';

import { useEffect, useRef } from 'react';
import { AssistantNotice } from './AssistantNotice';
import { AssistantWelcome } from './AssistantWelcome';
import { AttachGuide, type AttachLimits } from './AttachGuide';
import { AttachHint } from './AttachHint';
import { AiSettingsProposalCard } from './AiSettingsProposalCard';
import { BudgetProposalCard } from './BudgetProposalCard';
import { CategoryProposalCard } from './CategoryProposalCard';
import { ChatMessage } from './ChatMessage';
import { EntryEditProposalCard } from './EntryEditProposalCard';
import { EntryListCard } from './EntryListCard';
import { EntryProposalCard } from './EntryProposalCard';
import { DetailsLink } from './DetailsLink';
import { NavigationCard } from './NavigationCard';
import { NudgeProposalCard } from './NudgeProposalCard';
import { ForecastProposalCard } from './ForecastProposalCard';
import { PendingEntriesCard } from './PendingEntriesCard';
import { RecurrenceProposalCard } from './RecurrenceProposalCard';
import { SavedEntriesCard } from './SavedEntriesCard';
import { useDescribeDestination } from './useDescribeDestination';
import type { CategoryVisualSource } from './category-visual';
import type {
  AssistantCard,
  AssistantCardAction,
  AssistantMessage,
  SuggestionKey,
} from './assistant-types';

type AssistantThreadProps = {
  messages: AssistantMessage[];
  /** 내역 카드의 아이콘·색을 찾을 카테고리 목록 */
  categories?: CategoryVisualSource[];
  /** 카드의 버튼·스위치가 눌렸다. 실행은 페이지가 한다 */
  onCardAction: (messageId: string, cardId: string, action: AssistantCardAction) => void;
  onSelectSuggestion: (key: SuggestionKey) => void;
  onManualEntry: () => void;
  /** 실패한 답을 다시 요청한다 */
  onRetry?: (messageId: string) => void;
  /** 한 번에 받는 첨부의 상한 — 올리는 방법 안내에 적는다 */
  attachLimits?: AttachLimits;
};

const DEFAULT_ATTACH_LIMITS: AttachLimits = { files: 10, pdfs: 3, pages: 20 };

/**
 * 대화 본문. 메시지 목록을 말풍선과 카드로 그리고, 새 내용이 생기면 맨 아래로 스크롤한다.
 * 대화가 비어 있으면 첫 화면(인사 + 제안 칩)을 보여 준다.
 */
export function AssistantThread({
  messages,
  categories = [],
  onCardAction,
  onSelectSuggestion,
  onManualEntry,
  onRetry,
  attachLimits = DEFAULT_ATTACH_LIMITS,
}: AssistantThreadProps) {
  const describeDestination = useDescribeDestination();
  const endRef = useRef<HTMLDivElement>(null);

  // 스크롤 위치(DOM) 동기화: 메시지가 늘거나 마지막 답의 글자·카드가 바뀌면 맨 아래를 보이게 한다.
  const last = messages[messages.length - 1];
  const scrollKey = [
    messages.length,
    last?.text.length ?? 0,
    last?.role === 'assistant'
      ? `${last.state}:${last.cards.length}:${last.notice ?? ''}:${last.hint ?? ''}`
      : '',
  ].join('|');
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [scrollKey]);

  const renderCard = (messageId: string, card: AssistantCard) => {
    const act = (action: AssistantCardAction) => onCardAction(messageId, card.id, action);
    const confirm = () => act({ type: 'confirm' });
    const cancel = () => act({ type: 'cancel' });

    switch (card.kind) {
      case 'savedEntries':
        return (
          <SavedEntriesCard
            entries={card.entries}
            status={card.status}
            categories={categories}
            onUndo={() => act({ type: 'undo' })}
            onEditEntry={(index) => act({ type: 'editEntry', index })}
          />
        );
      case 'entryProposal':
        return (
          <EntryProposalCard
            entries={card.entries}
            fileKind={card.fileKind}
            status={card.status}
            savedCount={card.savedCount}
            failedCount={card.failedCount}
            totalCount={card.totalCount}
            onToggleEntry={(index, selected) => act({ type: 'toggleEntry', index, selected })}
            onEditEntry={(index) => act({ type: 'editEntry', index })}
            onEditSplit={(index) => act({ type: 'editSplit', index })}
            pendingReceipt={card.pendingReceipt}
            receiptUnread={card.receiptUnread}
            onApplyReceipt={(index) => act({ type: 'applyReceipt', index })}
            onDismissReceipt={() => act({ type: 'dismissReceipt' })}
            onConfirm={confirm}
            onCancel={cancel}
          />
        );
      case 'entryEditProposal':
        return (
          <EntryEditProposalCard
            operation={card.operation}
            changes={card.changes}
            entries={card.entries}
            matchedCount={card.matchedCount}
            range={card.range}
            status={card.status}
            doneCount={card.doneCount}
            categories={categories}
            onToggleEntry={(index, selected) => act({ type: 'toggleEntry', index, selected })}
            onConfirm={confirm}
            onCancel={cancel}
          />
        );
      case 'navigation': {
        const { pageLabel, details } = describeDestination(card.destination);
        if (card.variant === 'details') {
          return (
            <DetailsLink
              page={card.destination.page}
              pageLabel={pageLabel}
              details={card.authorName ? [...details, card.authorName] : details}
              onOpen={() => act({ type: 'go' })}
            />
          );
        }
        return (
          <NavigationCard
            pageLabel={pageLabel}
            details={details}
            onGo={() => act({ type: 'go' })}
          />
        );
      }
      case 'categoryProposal':
        return (
          <CategoryProposalCard
            mode={card.mode}
            name={card.name}
            icon={card.icon}
            color={card.color}
            group={card.group}
            subGroup={card.subGroup}
            parentName={card.parentName}
            changes={card.changes}
            childNames={card.childNames}
            clearsRecurrence={card.clearsRecurrence}
            usedCount={card.usedCount}
            status={card.status}
            errorCode={card.errorCode}
            onConfirm={confirm}
            onCancel={cancel}
          />
        );
      case 'aiSettingsProposal':
        return (
          <AiSettingsProposalCard
            changes={card.changes}
            status={card.status}
            onConfirm={confirm}
            onCancel={cancel}
          />
        );
      case 'budgetProposal':
        return (
          <BudgetProposalCard
            mode={card.mode}
            categoryName={card.categoryName}
            icon={card.icon}
            color={card.color}
            year={card.year}
            amount={card.amount}
            previousMonthly={card.previousMonthly}
            progress={card.progress}
            status={card.status}
            onConfirm={confirm}
            onCancel={cancel}
          />
        );
      case 'recurrenceProposal':
        return (
          <RecurrenceProposalCard
            mode={card.mode}
            name={card.name}
            icon={card.icon}
            color={card.color}
            group={card.group}
            subGroup={card.subGroup}
            isNewCategory={card.newCategory !== undefined}
            moveFrom={card.moveFrom}
            before={card.before}
            after={card.after}
            members={card.members}
            status={card.status}
            errorCode={card.errorCode}
            onConfirm={confirm}
            onCancel={cancel}
          />
        );
      case 'entryList':
        return (
          <EntryListCard
            entries={card.entries}
            matchedCount={card.matchedCount}
            categories={categories}
          />
        );
      case 'forecastProposal':
        return (
          <ForecastProposalCard
            mode={card.mode}
            plan={card.plan}
            previousPlan={card.previousPlan}
            balance={card.balance}
            before={card.before}
            after={card.after}
            outOfRange={card.outOfRange}
            status={card.status}
            onConfirm={confirm}
            onCancel={cancel}
            onOpen={() => act({ type: 'go' })}
          />
        );
      case 'nudgeProposal':
        return (
          <NudgeProposalCard
            partnerName={card.partnerName}
            message={card.message}
            cooldownMinutes={card.cooldownMinutes}
            status={card.status}
            onConfirm={confirm}
            onCancel={cancel}
          />
        );
    }
  };

  return (
    <div data-testid="assistant-thread" className="flex flex-col gap-4">
      {messages.length === 0 && <AssistantWelcome onSelectSuggestion={onSelectSuggestion} />}
      {messages.map((message) =>
        message.role === 'user' ? (
          <ChatMessage
            key={message.id}
            role="user"
            text={message.text}
            attachments={message.attachments}
          />
        ) : (
          <ChatMessage
            key={message.id}
            role="assistant"
            text={message.text}
            mood={message.mood}
            state={message.state}
            tone={message.tone}
            progress={message.progress}
          >
            {message.state === 'thinking' && message.pending && (
              <PendingEntriesCard pending={message.pending} progress={message.progress} />
            )}
            {message.cards.map((card) => (
              <div key={card.id}>{renderCard(message.id, card)}</div>
            ))}
            {message.hint === 'attachStatement' && (
              <AttachHint
                onAttach={() => onSelectSuggestion('attachFile')}
                onShowGuide={() => onSelectSuggestion('howToAttach')}
              />
            )}
            {message.hint === 'attachGuide' && (
              <AttachGuide
                limits={attachLimits}
                onAttach={() => onSelectSuggestion('attachFile')}
              />
            )}
            {message.notice && (
              <AssistantNotice
                variant={message.notice}
                onManualEntry={onManualEntry}
                onRetry={onRetry ? () => onRetry(message.id) : undefined}
              />
            )}
          </ChatMessage>
        )
      )}
      <div ref={endRef} aria-hidden />
    </div>
  );
}
