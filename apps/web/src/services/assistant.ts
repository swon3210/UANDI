import type { AssistantRequest, AssistantStreamEvent } from '@/lib/assistant/protocol';
import { AI_RATE_LIMITED, AI_REQUEST_FAILED, getAuthHeaders } from './ai';

const EVENT_TYPES = new Set(['text', 'action', 'progress', 'refusal', 'error', 'done']);

function toEvent(line: string): AssistantStreamEvent | null {
  try {
    const value: unknown = JSON.parse(line);
    if (typeof value !== 'object' || value === null) return null;
    const type = (value as { type?: unknown }).type;
    if (typeof type !== 'string' || !EVENT_TYPES.has(type)) return null;
    if (type === 'text' && typeof (value as { delta?: unknown }).delta !== 'string') return null;
    if (type === 'progress') {
      const { done, total } = value as { done?: unknown; total?: unknown };
      if (!Number.isInteger(done) || !Number.isInteger(total)) return null;
    }
    return value as AssistantStreamEvent;
  } catch {
    return null;
  }
}

/**
 * 말랑이 대화 한 턴을 보내고, 서버가 흘려보내는 이벤트를 차례로 넘겨준다
 * (`/api/ai/assistant`, 한 줄에 JSON 하나).
 *
 * 한도 초과는 `AI_RATE_LIMITED`, 그 밖의 요청 실패는 `AI_REQUEST_FAILED`로 던진다.
 * 처리 중 오류는 던지지 않고 `error` 이벤트로 온다. `action` 이벤트의 내용은 검증 전이므로
 * 받는 쪽이 `assistantActionSchema`로 확인해야 한다.
 */
export async function streamAssistantTurn(
  request: AssistantRequest,
  onEvent: (event: AssistantStreamEvent) => void
): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/assistant', {
    method: 'POST',
    headers,
    body: JSON.stringify(request),
  });
  if (!res.ok || !res.body) {
    throw new Error(res.status === 429 ? AI_RATE_LIMITED : AI_REQUEST_FAILED);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  const emitLines = (flush: boolean) => {
    const lines = pending.split('\n');
    pending = flush ? '' : (lines.pop() ?? '');
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = toEvent(line);
      if (event) onEvent(event);
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    pending += decoder.decode(value, { stream: true });
    emitLines(false);
  }
  pending += decoder.decode();
  emitLines(true);
}
