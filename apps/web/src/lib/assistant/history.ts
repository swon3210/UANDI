import type {
  AssistantCard,
  AssistantMessage,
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
    case 'navigation':
      return `[화면 이동: ${card.destination.page}]`;
    case 'categoryProposal':
      return `[카테고리 ${card.mode === 'add' ? '추가' : '수정'} 제안: ${card.name} — ${STATUS_NOTE[card.status]}]`;
    case 'aiSettingsProposal':
      return `[AI 설정 변경 제안 ${card.changes.length}건 — ${STATUS_NOTE[card.status]}]`;
    case 'budgetProposal':
      return `[예산 제안: ${card.categoryName} ${card.amount.kind === 'monthly' ? '월' : '연'} ${card.amount.value} — ${STATUS_NOTE[card.status]}]`;
  }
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
      const notes = m.cards.map(describeCard);
      return { role: 'assistant', text: [m.text, ...notes].filter(Boolean).join('\n') };
    })
    .filter((item) => item.text.trim().length > 0)
    .slice(-ASSISTANT_HISTORY_MAX)
    .map((item) => ({ ...item, text: item.text.slice(0, 1000) }));
}
