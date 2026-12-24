import { formatRecurrence } from '@uandi/cashbook-core';
import type {
  AssistantCard,
  AssistantMessage,
  AssistantReplyMessage,
} from '@/components/cashbook/assistant/assistant-types';
import { ASSISTANT_HISTORY_MAX, type AssistantHistoryItem } from './protocol';

const STATUS_NOTE: Record<string, string> = {
  pending: '확인 대기',
  running: '실행 중',
  done: '사용자가 확인해 실행됨',
  dismissed: '사용자가 취소함',
  failed: '실패',
  saved: '저장됨',
  undoing: '되돌리는 중',
  undone: '사용자가 되돌림',
};

/** 카드가 무엇이었는지 모델이 다음 턴에 알 수 있게 한 줄로 적는다(화면에는 나오지 않는다). */
function describeCard(card: AssistantCard): string {
  switch (card.kind) {
    case 'savedEntries':
      return `[내역 ${card.entries.length}건 ${STATUS_NOTE[card.status]}: ${card.entries
        .slice(0, 3)
        .map((e) => `${e.category} ${e.amount} ${e.description}`.trim())
        .join(' / ')}]`;
    case 'entryProposal':
      return `[내역 ${card.entries.length}건 확인 카드 — ${STATUS_NOTE[card.status]}]`;
    case 'entryEditProposal': {
      const what = card.operation === 'delete' ? '삭제' : '수정';
      const change = card.changes
        ? ` (${Object.entries(card.changes)
            .map(([field, value]) => `${field}→${value}`)
            .join(', ')})`
        : '';
      const found = card.entries
        .slice(0, 3)
        .map((e) => `${e.date} ${e.category} ${e.amount} ${e.description}`.trim())
        .join(' / ');
      return `[내역 ${what} 제안${change}: 찾은 ${card.matchedCount}건 — ${found} — ${STATUS_NOTE[card.status]}]`;
    }
    case 'navigation':
      return card.variant === 'details'
        ? `[자세히 보기 링크: ${card.destination.page}]`
        : `[화면 이동: ${card.destination.page}]`;
    case 'categoryProposal': {
      const what = card.mode === 'add' ? '추가' : card.mode === 'update' ? '수정' : '삭제';
      return `[카테고리 ${what} 제안: ${card.name} — ${STATUS_NOTE[card.status]}]`;
    }
    case 'aiSettingsProposal':
      return `[AI 설정 변경 제안 ${card.changes.length}건 — ${STATUS_NOTE[card.status]}]`;
    case 'budgetProposal':
      return card.mode === 'delete'
        ? `[예산 삭제 제안: ${card.categoryName} — ${STATUS_NOTE[card.status]}]`
        : `[예산 제안: ${card.categoryName} ${card.amount.kind === 'monthly' ? '월' : '연'} ${card.amount.value} — ${STATUS_NOTE[card.status]}]`;
    case 'recurrenceProposal': {
      const what = card.mode === 'remove' ? '해제' : card.before?.enabled ? '수정' : '등록';
      const amount = card.after.expectedAmount ? ` ${card.after.expectedAmount}` : '';
      const auto = card.after.autoRecord ? ' 자동 기록' : '';
      return `[정기 발생 ${what} 제안: ${card.name} ${formatRecurrence(card.after)}${amount}${auto} — ${STATUS_NOTE[card.status]}]`;
    }
    case 'entryList':
      return `[내역 목록 ${card.matchedCount}건: ${card.entries
        .slice(0, 3)
        .map((e) => `${e.date} ${e.description || e.category} ${e.amount}`)
        .join(' / ')}]`;
    case 'nudgeProposal':
      return `[짝꿍에게 콕 찌르기 제안: "${card.message}" — ${card.status === 'done' ? '보냄' : STATUS_NOTE[card.status]}]`;
    case 'forecastProposal': {
      if (card.mode === 'balance') {
        return `[실제 잔액 저장 제안: ${card.balance?.amount} — ${STATUS_NOTE[card.status]}]`;
      }
      const what = { addPlan: '추가', updatePlan: '수정', removePlan: '삭제' }[card.mode];
      const plan = card.plan;
      return `[계획 ${what} 제안: ${plan?.date} ${plan?.name} ${plan?.type === 'income' ? '+' : '-'}${plan?.amount} — ${STATUS_NOTE[card.status]}]`;
    }
  }
}

/**
 * 답 아래에 앱이 붙여 보여 준 안내. 말풍선의 글("세 가지 방법으로 넘겨줄 수 있어요.")만 보면 모델은
 * 방법을 아직 설명하지 않은 줄 알고, 다음 말이 무엇이든 안내를 한 번 더 띄운다. 이미 보여 줬다고 적어 준다.
 */
const HINT_NOTE: Record<NonNullable<AssistantReplyMessage['hint']>, string> = {
  attachGuide:
    '[앱이 내역 올리는 방법(화면 캡처·내역서 PDF·결제 문자)을 화면에 이미 보여 줌 — 사용자가 다시 묻지 않으면 또 보여 주지 않는다]',
  attachStatement: '[앱이 카드·계좌 내역을 파일로 올릴 수 있다고 한 번 알려 줌]',
};

/**
 * 답(`replyId`)이 받은 사용자 말보다 앞선 대화.
 *
 * 턴은 차례가 왔을 때 지난 대화를 만든다. 답을 기다리지 않고 이어서 보낸 말이라도, 자기 차례에는
 * 앞 턴의 결과가 이미 대화에 들어 있다. 그 뒤에 보낸 말은 아직 일어나지 않은 일이라 넣지 않는다.
 */
export function messagesBeforeTurn(
  messages: AssistantMessage[],
  replyId: string
): AssistantMessage[] {
  const index = messages.findIndex((m) => m.id === replyId);
  if (index < 0) return messages;
  const hasOwnQuestion = index > 0 && messages[index - 1].role === 'user';
  return messages.slice(0, hasOwnQuestion ? index - 1 : index);
}

/**
 * 지난 대화를 모델에 보낼 형태로 줄인다. 말랑이의 답에는 카드 요약을 덧붙여
 * "아니 60만원으로" 같은 이어지는 말이 무엇을 가리키는지 알 수 있게 한다.
 */
export function toAssistantHistory(messages: AssistantMessage[]): AssistantHistoryItem[] {
  return messages
    .filter((m) => m.role === 'user' || m.state === 'done')
    .map((m): AssistantHistoryItem => {
      if (m.role === 'user') return { role: 'user', text: m.text };
      const notes = [...m.cards.map(describeCard), ...(m.hint ? [HINT_NOTE[m.hint]] : [])];
      return { role: 'assistant', text: [m.text, ...notes].filter(Boolean).join('\n') };
    })
    .filter((item) => item.text.trim().length > 0)
    .slice(-ASSISTANT_HISTORY_MAX)
    .map((item) => ({ ...item, text: item.text.slice(0, 1000) }));
}
