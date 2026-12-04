import type { AssistantAction, AssistantStreamEvent } from '@/lib/assistant/protocol';
import type {
  BudgetOutput,
  EntriesOutput,
  ReadToolName,
  RecurringOutput,
  TotalsOutput,
} from './assistant-data-core';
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
  /** 데이터를 읽고 답한다 — 서버가 실제로 읽고(`runReadTool`), 답은 `mockReadAnswer`가 만든다 */
  | { kind: 'read'; tool: ReadToolName; args: Record<string, unknown> }
  | { kind: 'text'; text: string };

/** "50만원" → 500000, "9,000원" → 9000. 못 찾으면 null */
function findAmount(text: string): number | null {
  const match = text.match(/(\d[\d,]*)\s*(만|천)?\s*원/) ?? text.match(/(\d[\d,]*)\s*(만|천)?/);
  if (!match) return null;
  const base = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(base)) return null;
  return base * (match[2] === '만' ? 10_000 : match[2] === '천' ? 1_000 : 1);
}

/** 금액이 "원"과 함께 적혀 있을 때만 읽는다("9000원"). 날짜 숫자를 금액으로 오인하지 않게 한다 */
function findAmountOrNull(text: string): number | null {
  return /\d[\d,]*\s*(만|천)?\s*원/.test(text) ? findAmount(text) : null;
}

/** "상대방이 올린", "짝꿍이 쓴" → 상대가 적은 것, "내가 쓴" → 내가 적은 것 */
function findAuthor(text: string): 'me' | 'partner' | null {
  if (/상대방|짝꿍|남편|아내|와이프|여자\s*친구|남자\s*친구|여친|남친/.test(text)) return 'partner';
  if (/내가/.test(text)) return 'me';
  return null;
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

  // 짝꿍에게 콕 찌르기: "그저께 네일 받은 거 넣어달라고 짝꿍한테 말해줘", "짝꿍 콕 찔러줘"
  if (findAuthor(text) === 'partner' && /콕\s*찔러|말해\s*줘|전해\s*줘|부탁해\s*줘/.test(text)) {
    const quoted = text.match(/^(.*?)(달라고|라고)\s/);
    const message = quoted
      ? `${quoted[1].trim()}${quoted[2] === '달라고' ? '줘' : ''}`
      : '가계부 입력 부탁해';
    return { kind: 'action', action: { type: 'nudge', message } };
  }

  // 화면을 열어 달라는 말만 바로 이동한다: "이번 달 식비 내역 화면 열어줘"
  if (text.includes('화면') && (text.includes('열어') || text.includes('보여'))) {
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

  // 데이터를 묻는 말
  const thisMonth = text.includes('이번 달') ? today.slice(0, 7) : null;
  if (
    text.includes('고정 지출') &&
    /뭐|알려|얼마|언제|\?/.test(text) &&
    !/해제|등록|바꿔/.test(text)
  ) {
    return { kind: 'read', tool: 'read_recurring', args: { group: null } };
  }
  if (
    text.includes('예산') &&
    /얼마|남았|\?/.test(text) &&
    !/없애|지워/.test(text) &&
    findAmountOrNull(text) === null
  ) {
    return {
      kind: 'read',
      tool: 'read_budget',
      args: { month: thisMonth, category: findCategoryName(text, names) },
    };
  }
  if (text.includes('최근') || (text.includes('내역') && /알려|보여/.test(text))) {
    return {
      kind: 'read',
      tool: 'read_entries',
      args: {
        month: thisMonth,
        startDate: null,
        endDate: null,
        entryType: null,
        category: findCategoryName(text, names),
        keyword: text.match(/(\S+)\s*(?:들어간|있는)\s*내역/)?.[1] ?? null,
        amount: null,
        author: findAuthor(text),
        limit: null,
      },
    };
  }
  if (text.includes('얼마') && /썼|벌었|나갔|들어왔|합계/.test(text)) {
    return {
      kind: 'read',
      tool: 'read_totals',
      args: {
        month: thisMonth,
        startDate: null,
        endDate: null,
        entryType: /벌었|들어왔/.test(text) ? 'income' : 'expense',
        category: findCategoryName(text, names),
        author: findAuthor(text),
        groupBy: null,
      },
    };
  }

  // 고정 지출 해제: "넷플릭스 고정 지출 해제해줘"
  const recurrenceRemove = text.match(/(\S+)\s*고정\s*지출\s*해제/);
  if (recurrenceRemove) {
    return {
      kind: 'action',
      action: {
        type: 'setRecurrence',
        operation: 'remove',
        target: recurrenceRemove[1],
        targetSubGroup: null,
      },
    };
  }

  // 고정 지출 등록·수정: "월세 매달 25일 80만원 등록해줘", "월세 매달 27일로 바꿔줘"
  const recurrenceSet = text.match(/(\S+)\s*(?:매달|매월)\s*(\d{1,2})일/);
  if (recurrenceSet && (text.includes('등록') || text.includes('바꿔'))) {
    const target = recurrenceSet[1];
    const income = text.includes('들어와') || text.includes('수입');
    const leadDays = text.match(/(\d)일\s*전/);
    return {
      kind: 'action',
      action: {
        type: 'setRecurrence',
        operation: 'set',
        target,
        targetSubGroup: null,
        newCategoryGroup: names.includes(target) ? null : income ? 'income' : 'expense',
        icon: null,
        changes: {
          dayOfMonth: Number(recurrenceSet[2]),
          week: null,
          weekday: null,
          intervalMonths: null,
          anchorMonth: null,
          expectedAmount: findAmountOrNull(text),
          leadDays: leadDays ? Number(leadDays[1]) : null,
          autoRecord: text.includes('자동') ? true : null,
          payer: text.includes('짝꿍') ? 'partner' : null,
        },
      },
    };
  }

  // 내역 고치기: "김치찌개 내역 카테고리를 교통으로 바꿔줘" / 지우기: "김치찌개 내역 지워줘"
  const entryUpdate = text.match(/(\S+)\s*내역\s*카테고리를\s*(\S+?)(?:으로|로)\s*바꿔/);
  const entryDelete = text.match(/(\S+)\s*내역\s*지워/);
  if (entryUpdate || entryDelete) {
    const filter = {
      month: text.includes('이번 달') ? today.slice(0, 7) : null,
      startDate: null,
      endDate: null,
      type: null,
      category: null,
      // "내역" 앞의 낱말 중 숫자·기간이 아닌 마지막 것("이번 달 김치찌개 9000원 내역" → 김치찌개)
      keyword:
        text
          .slice(0, text.indexOf('내역'))
          .split(/\s+/)
          .filter((word) => word && !/\d/.test(word) && !['이번', '달', '지난달'].includes(word))
          .pop() ?? null,
      amount: findAmountOrNull(text),
    };
    return {
      kind: 'action',
      action: entryUpdate
        ? {
            type: 'editEntries',
            operation: 'update',
            filter,
            changes: {
              type: null,
              category: entryUpdate[2],
              categorySubGroup: null,
              amount: null,
              date: null,
              description: null,
            },
          }
        : { type: 'editEntries', operation: 'delete', filter },
    };
  }

  // 카테고리 지우기: "반려동물 카테고리 지워줘"
  const categoryDelete = text.match(/(\S+)\s*카테고리\s*지워/);
  if (categoryDelete) {
    return {
      kind: 'action',
      action: { type: 'deleteCategory', target: categoryDelete[1], targetSubGroup: null },
    };
  }

  // 분류 규칙 지우기: "스타벅스 규칙 지워줘"
  const ruleDelete = text.match(/(\S+)\s*규칙\s*지워/);
  if (ruleDelete) {
    return {
      kind: 'action',
      action: {
        type: 'updateAiSettings',
        changes: [{ kind: 'removeCategoryRule', match: ruleDelete[1] }],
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

  // 예산 없애기: "식비 예산 없애줘" / "식비 예산 지워줘"
  if (text.includes('예산') && (text.includes('없애') || text.includes('지워'))) {
    const category = findCategoryName(text, names);
    if (category) {
      return {
        kind: 'action',
        action: { type: 'deleteBudget', category, categorySubGroup: null },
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

/** 읽은 결과로 목이 내놓는 답. 실제 모델은 같은 결과(JSON)를 받아 스스로 답을 쓴다 */
export function mockReadAnswer(tool: ReadToolName, output: Record<string, unknown>): string {
  if (output.error === 'categoryNotFound')
    return `${String(output.category)} 카테고리를 찾지 못했어요.`;
  if (output.error) return '조회하지 못했어요.';
  switch (tool) {
    case 'read_budget': {
      const budget = output as BudgetOutput;
      const row = budget.rows.length === 1 ? budget.rows[0] : null;
      if (!row) {
        return `이번 달 지출 예산은 ${budget.totalExpenseBudget}이고, 지금까지 ${budget.totalExpenseSpent}를 썼어요.`;
      }
      return row.budget === null
        ? `${row.category}에 정한 예산이 없어요. 이번 달에는 ${row.spent}를 썼어요.`
        : `${row.category} 이번 달 예산은 ${row.budget}이고, 지금까지 ${row.spent}를 써서 ${row.remaining} 남았어요.`;
    }
    case 'read_totals': {
      const totals = output as TotalsOutput;
      const label = `${totals.category ? `${totals.category} ` : ''}${totals.entryType === 'income' ? '수입' : '지출'}`;
      if (totals.count === 0) return `${label} 기록이 없어요.`;
      const total = totals.entryType === 'income' ? totals.incomeTotal : totals.expenseTotal;
      return `${label}은 ${totals.count}건, 합계 ${total}이에요.`;
    }
    case 'read_entries': {
      // 내역은 앱이 목록 카드로 보여 주므로 글은 건수만 말한다
      const { matchedCount } = output as EntriesOutput;
      if (matchedCount === 0) return '찾는 기간에 기록이 없어요.';
      return `최근 기록 ${matchedCount}건이에요.`;
    }
    case 'read_recurring': {
      const { items } = output as RecurringOutput;
      if (items.length === 0) return '켜 둔 고정 지출이 없어요.';
      const lines = items.map((i) =>
        [i.category, i.schedule, i.expectedAmount].filter(Boolean).join(' ')
      );
      return `등록된 고정 지출은 ${lines.join(', ')}이에요.`;
    }
  }
}

/** 글자가 흘러나오는 것처럼 두 번에 나눠 보낸다 */
export function mockTextEvents(text: string): AssistantStreamEvent[] {
  const half = Math.ceil(text.length / 2);
  return [
    { type: 'text', delta: text.slice(0, half) },
    { type: 'text', delta: text.slice(half) },
  ].filter((e) => e.delta.length > 0) as AssistantStreamEvent[];
}
