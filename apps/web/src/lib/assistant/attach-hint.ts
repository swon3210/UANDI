// 내역 올리기 안내를 붙일지 정한다 (docs/pages/inner/cashbook-assistant.md 「내역 올리기 안내」).
//
// 여러 건을 손으로 적는 사람에게 카드·계좌 내역을 통째로 올리는 길을 한 번 알려 준다.
// 판단은 대화 기록만으로 한다 — 모델에게 맡기지 않는다.

import type { AssistantMessage } from '@/components/cashbook/assistant/assistant-types';

/** 직접 적어 바로 저장한 내역이 이만큼 쌓이면 권한다 */
export const ATTACH_HINT_AFTER_ENTRIES = 3;

/**
 * 방금 `newlySaved`건을 바로 저장한 답에 안내를 붙일지.
 * `messages`는 그 답이 완성되기 전의 대화다(방금 보낸 사용자 메시지는 들어 있어도 된다).
 */
export function shouldHintAttach(messages: AssistantMessage[], newlySaved: number): boolean {
  let savedBefore = 0;
  for (const message of messages) {
    if (message.role === 'user') {
      // 파일을 올려 본 사람에게는 권하지 않는다
      if (message.attachments.length > 0) return false;
      continue;
    }
    // 대화당 한 번만
    if (message.hint) return false;
    for (const card of message.cards) {
      if (card.kind === 'savedEntries') savedBefore += card.entries.length;
    }
  }
  return savedBefore + newlySaved >= ATTACH_HINT_AFTER_ENTRIES;
}

/**
 * 바로 앞의 답이 이미 올리는 방법 안내인지. `messages`는 이번 턴보다 앞선 대화다(`messagesBeforeTurn`).
 *
 * 모델이 안내를 또 고르더라도 같은 카드를 연달아 붙이지 않기 위한 마지막 안전망이다 — 긴 카드가 두 번
 * 쌓이면 대화가 통째로 밀려난다. 그 사이에 다른 답이 끼어 있으면 화면에서 멀어졌으니 다시 보여 준다.
 */
export function isAttachGuideJustShown(messages: AssistantMessage[]): boolean {
  const last = messages[messages.length - 1];
  return last?.role === 'assistant' && last.hint === 'attachGuide';
}
