// 보낸 즉시 자리 잡아 두기 (docs/pages/inner/cashbook-assistant.md 「보낸 즉시 자리 잡기」).
//
// 답이 오기 전에는 이번 말이 내역인지 알 수 없다(그건 모델이 정한다). 그래서 글만 보고 **짐작**해
// "적는 중" 카드를 먼저 띄운다. 짐작이 틀리면 카드는 답이 올 때 조용히 사라질 뿐이고,
// 실제로 무엇을 할지는 여전히 서버의 답이 정한다.

import type {
  AssistantMessage,
  PendingCard,
} from '@/components/cashbook/assistant/assistant-types';

/** 금액으로 보이는 표현: 숫자 + 화폐 단위, 또는 화폐 기호 + 숫자 */
const AMOUNT = /\d[\d,.]*\s*(?:원|천|만|억|won|krw|달러|dollars?|usd|엔|유로|위안)|[₩$€¥£]\s*\d/i;

/** 금액이 있어도 내역을 적는 말이 아닐 때가 많은 표현(예산·조회·질문) */
const NOT_AN_ENTRY = /예산|목표|budget|보여|찾아|알려|얼마|어떻게|show|find|how|[?？]/i;

/** 자리 잡는 카드에 그릴 줄 수의 상한 — 더 많아도 카드가 화면을 다 차지하지 않게 */
export const PENDING_ROWS_MAX = 5;

/**
 * 방금 보낸 말에 미리 띄울 카드를 정한다. 띄우지 않으면 undefined.
 *
 * - 첨부가 있으면 언제나 "읽는 중" 카드 — 첨부가 있는 턴은 늘 내역 읽기다.
 * - 글에 금액이 보이면 "적는 중" 카드. 줄(쉼표·줄바꿈으로 나눈 토막) 중 금액이 든 것만큼 줄을 그린다.
 * - 말랑이가 방금 무언가를 물었으면(`previous.mood === 'curious'`) 짐작하지 않는다. 금액만 답하는 말은
 *   예산 금액일 수도, 확인 카드에 대한 대꾸일 수도 있다.
 */
export function guessPendingCard(options: {
  message: string;
  attachmentCount: number;
  /** 이번 말 바로 앞의 메시지 */
  previous?: AssistantMessage;
}): PendingCard | undefined {
  const { message, attachmentCount, previous } = options;
  if (attachmentCount > 0) return { kind: 'reading' };
  if (previous?.role === 'assistant' && previous.mood === 'curious') return undefined;
  if (NOT_AN_ENTRY.test(message)) return undefined;

  const rows = message.split(/[\n,，]/).filter((part) => AMOUNT.test(part)).length;
  if (rows === 0) return undefined;
  return { kind: 'writing', rows: Math.min(rows, PENDING_ROWS_MAX) };
}
