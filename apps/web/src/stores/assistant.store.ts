// 말랑이 대화 상태 (docs/pages/inner/cashbook-assistant.md 「상태 모델」)
//
// 앱을 켜 둔 동안만 메모리에 둔다 — 다른 페이지에 다녀와도 남고, 새로고침·앱 종료 시 사라진다.
// 다음 단계(여러 대화를 세션 단위로 저장)를 위해 `세션 id → 메시지 목록`으로 잡아 둔다.

import { atom } from 'jotai';
import type {
  AssistantCard,
  AssistantMessage,
  AssistantReplyMessage,
  AssistantSession,
} from '@/components/cashbook/assistant/assistant-types';

export type AssistantState = {
  /** 이 대화의 주인. 계정이 바뀌면 이전 계정의 대화를 보여 주지 않는다 */
  ownerUid: string | null;
  activeSessionId: string | null;
  sessions: Record<string, AssistantSession>;
};

const EMPTY_STATE: AssistantState = { ownerUid: null, activeSessionId: null, sessions: {} };

export const assistantStateAtom = atom<AssistantState>(EMPTY_STATE);

export function newAssistantId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** 지금 보고 있는 대화의 메시지. 다른 계정의 대화면 비어 있는 것으로 본다. */
export function selectMessages(state: AssistantState, uid: string | null): AssistantMessage[] {
  if (!uid || state.ownerUid !== uid || !state.activeSessionId) return [];
  return state.sessions[state.activeSessionId]?.messages ?? [];
}

/** 활성 세션의 메시지 목록을 바꾼다. 세션이 없거나 주인이 다르면 새 세션에서 시작한다. */
function updateMessages(
  state: AssistantState,
  uid: string,
  update: (messages: AssistantMessage[]) => AssistantMessage[]
): AssistantState {
  const base = state.ownerUid === uid ? state : { ...EMPTY_STATE, ownerUid: uid };
  const sessionId = base.activeSessionId ?? newAssistantId('session');
  const session = base.sessions[sessionId] ?? {
    id: sessionId,
    startedAt: Date.now(),
    messages: [],
  };
  return {
    ...base,
    activeSessionId: sessionId,
    sessions: {
      ...base.sessions,
      [sessionId]: { ...session, messages: update(session.messages) },
    },
  };
}

export function appendMessages(
  state: AssistantState,
  uid: string,
  messages: AssistantMessage[]
): AssistantState {
  return updateMessages(state, uid, (prev) => [...prev, ...messages]);
}

/** 말랑이의 답 하나를 고친다. 그 답이 없으면(다른 계정의 대화가 됐으면) 아무것도 하지 않는다. */
export function updateReply(
  state: AssistantState,
  uid: string,
  messageId: string,
  update: (reply: AssistantReplyMessage) => AssistantReplyMessage
): AssistantState {
  if (state.ownerUid !== uid) return state;
  return updateMessages(state, uid, (messages) =>
    messages.map((m) => (m.id === messageId && m.role === 'assistant' ? update(m) : m))
  );
}

export function updateCard(
  state: AssistantState,
  uid: string,
  messageId: string,
  cardId: string,
  update: (card: AssistantCard) => AssistantCard
): AssistantState {
  return updateReply(state, uid, messageId, (reply) => ({
    ...reply,
    cards: reply.cards.map((card) => (card.id === cardId ? update(card) : card)),
  }));
}

export function findCard(
  state: AssistantState,
  uid: string,
  messageId: string,
  cardId: string
): AssistantCard | null {
  const message = selectMessages(state, uid).find((m) => m.id === messageId);
  if (!message || message.role !== 'assistant') return null;
  return message.cards.find((card) => card.id === cardId) ?? null;
}
