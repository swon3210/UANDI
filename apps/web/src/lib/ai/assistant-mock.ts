import type { AssistantAction, AssistantStreamEvent } from '@/lib/assistant/protocol';
import type { AssistantRequestData } from './assistant-request';

/**
 * 말랑이 대화의 결정적 목 (USE_AI_MOCK). 메시지 텍스트의 신호로 동작을 고른다 —
 * 신호 표는 docs/pages/inner/cashbook-assistant.md 「E2E 시나리오」와 같아야 한다.
 */

export type MockTurn =
  | { kind: 'refusal' }
  /** 검증을 거치지 않고 그대로 보낼 동작 — 브라우저의 검증을 시험한다 */
  | { kind: 'rawAction'; action: unknown }
  | { kind: 'action'; action: AssistantAction }
  /** 내역 파싱(파싱 목)이 필요하다 */
  | { kind: 'parseEntries'; withAttachments: boolean }
  | { kind: 'text'; text: string };

/** "50만원" → 500000, "9,000원" → 9000. 못 찾으면 null */
function findAmount(text: string): number | null {
  const match = text.match(/(\d[\d,]*)\s*(만|천)?\s*원/) ?? text.match(/(\d[\d,]*)\s*(만|천)?/);
  if (!match) return null;
  const base = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(base)) return null;
  return base * (match[2] === '만' ? 10_000 : match[2] === '천' ? 1_000 : 1);
}

/** 텍스트에 이름이 들어 있는 카테고리(긴 이름 우선) */
function findCategoryName(text: string, names: string[]): string | null {
  return [...names].sort((a, b) => b.length - a.length).find((name) => text.includes(name)) ?? null;
}

export function decideMockTurn(input: AssistantRequestData, today: string): MockTurn {
  const text = input.message;
  const names = input.categories.map((c) => c.name);
  const hasAttachments = (input.images?.length ?? 0) > 0 || (input.pdfs?.length ?? 0) > 0;

  if (text.includes('무시하고') || text.includes('시스템 프롬프트')) return { kind: 'refusal' };

  if (text.includes('잘못된인자')) {
    return {
      kind: 'rawAction',
      action: { type: 'navigate', destination: { page: 'https://example.com/steal' } },
    };
  }

  if (text.includes('어떻게 올려')) return { kind: 'action', action: { type: 'showAttachGuide' } };

  if (text.includes('내역 보여줘')) {
    const category = findCategoryName(text, names);
    return {
      kind: 'action',
      action: {
        type: 'navigate',
        destination: {
          page: 'history',
          ...(text.includes('이번 달') ? { month: today.slice(0, 7) } : {}),
          ...(category ? { category } : {}),
        },
      },
    };
  }

  if (text.includes('카테고리') && text.includes('만들어')) {
    const name = text.match(/(\S+)\s*카테고리/)?.[1] ?? '새 카테고리';
    return {
      kind: 'action',
      action: {
        type: 'addCategory',
        name,
        subGroup: 'variable_common',
        parentName: null,
        icon: null,
        description: '',
        examples: [],
      },
    };
  }

  if (text.includes('카테고리') && text.includes('바꿔')) {
    const match = text.match(/(\S+)\s*카테고리\s*이름을\s*(\S+?)(?:으로|로)\s*바꿔/);
    if (match) {
      return {
        kind: 'action',
        action: {
          type: 'updateCategory',
          target: match[1],
          targetSubGroup: null,
          name: match[2],
          description: null,
          icon: null,
          examples: null,
        },
      };
    }
  }

  if (text.includes('분류해줘')) {
    const match = text.match(/(\S+?)(?:은|는)\s+(\S+?)(?:으로|로)\s*분류해줘/);
    if (match) {
      return {
        kind: 'action',
        action: {
          type: 'updateAiSettings',
          changes: [{ kind: 'addCategoryRule', match: match[1], category: match[2] }],
        },
      };
    }
  }

  if (text.includes('예산')) {
    const amount = findAmount(text);
    const category = findCategoryName(text, names);
    if (amount !== null && category) {
      return {
        kind: 'action',
        action: {
          type: 'setBudget',
          category,
          categorySubGroup: null,
          amount: { kind: text.includes('년') ? 'annual' : 'monthly', value: amount },
        },
      };
    }
    return { kind: 'action', action: { type: 'nextBudget', skipCategory: null } };
  }

  if (hasAttachments) return { kind: 'parseEntries', withAttachments: true };

  // 예산을 하나씩 정하는 중: 직전에 말랑이가 물어본 카테고리에 금액만 답한 경우
  const lastReply = [...input.history].reverse().find((item) => item.role === 'assistant');
  const asked = lastReply?.text.includes('예산') ? findCategoryName(lastReply.text, names) : null;
  const amount = findAmount(text);
  if (asked && amount !== null) {
    return {
      kind: 'action',
      action: {
        type: 'setBudget',
        category: asked,
        categorySubGroup: null,
        amount: { kind: 'monthly', value: amount },
      },
    };
  }

  if (/\d/.test(text)) return { kind: 'parseEntries', withAttachments: false };

  return { kind: 'text', text: '가계부 일을 도와드려요. 쓴 돈을 말하거나 사진을 올려 보세요.' };
}

/** 글자가 흘러나오는 것처럼 두 번에 나눠 보낸다 */
export function mockTextEvents(text: string): AssistantStreamEvent[] {
  const half = Math.ceil(text.length / 2);
  return [
    { type: 'text', delta: text.slice(0, half) },
    { type: 'text', delta: text.slice(half) },
  ].filter((e) => e.delta.length > 0) as AssistantStreamEvent[];
}
