import type { Locale } from '@/lib/locale';
import type { AssistantAction, AssistantStreamEvent } from '@/lib/assistant/protocol';
import { checkAssistantRequest } from './assistant-guard';
import { decideMockTurn, mockTextEvents } from './assistant-mock';
import { buildAssistantInput, buildAssistantInstructions } from './assistant-prompt';
import { hasAttachments, type AssistantRequestData } from './assistant-request';
import { ASSISTANT_TOOLS, toAssistantAction } from './assistant-tools';
import { getCoupleCurrencyAdmin } from './couple-currency';
import { getOpenAIClient } from './openai';
import { PARSE_MODEL, resolveToday } from './parse-entries-core';
import { parseEntriesInputSchema, runParseEntries } from './parse-entries-run';

export type AssistantTurnContext = {
  coupleId: string;
  locale: Locale;
};

export type AssistantTurnOutcome = {
  /** 요청 검사에 걸려 처리하지 않았다 */
  refused: boolean;
  /** 첨부(사진·PDF)를 실제로 읽었다 — 기존 AI 한도를 쓰는 턴 */
  readFiles: boolean;
};

type Push = (event: AssistantStreamEvent) => void;

/**
 * 내역 파싱을 돌려 `entries` 동작으로 만든다. 화면의 빠른 추가와 같은 `runParseEntries`를 쓴다.
 * 아무것도 읽지 못하면(모든 호출 실패) 던진다.
 */
async function buildEntriesAction(
  context: AssistantTurnContext,
  input: AssistantRequestData,
  text: string,
  withAttachments: boolean
): Promise<AssistantAction> {
  const parseInput = parseEntriesInputSchema.safeParse({
    text,
    categories: input.categories.map((c) => ({
      name: c.name,
      group: c.group,
      ...(c.description ? { description: c.description } : {}),
      ...(c.examples && c.examples.length > 0 ? { examples: c.examples } : {}),
    })),
    ...(withAttachments ? { images: input.images, pdfs: input.pdfs } : {}),
    categoryHints: input.categoryHints,
    today: input.today,
  });
  if (!parseInput.success) throw new Error('[assistant] 내역 파싱 입력이 올바르지 않습니다');

  const output = await runParseEntries(context, parseInput.data);
  return {
    type: 'entries',
    // 저장 스키마(메모 200자, 양의 정수 금액, 빈 카테고리 불가)에 맞지 않는 건은 여기서 뺀다
    entries: output.entries
      .map((e) => ({
        ...e,
        category: e.category.trim(),
        description: e.description.trim().slice(0, 200),
      }))
      .filter((e) => e.category.length > 0 && Number.isInteger(e.amount) && e.amount > 0),
    // 파일에서 읽었으면 판별한 종류를 알려 준다(판별하지 못했으면 unknown)
    fileKind: withAttachments ? (output.sourceKind ?? 'unknown') : null,
    failedCount: output.failedCount,
    totalCount: output.totalCount,
  };
}

async function runMockTurn(
  context: AssistantTurnContext,
  input: AssistantRequestData,
  push: Push
): Promise<AssistantTurnOutcome> {
  const turn = decideMockTurn(input, resolveToday(input.today));
  switch (turn.kind) {
    case 'refusal':
      push({ type: 'refusal' });
      return { refused: true, readFiles: false };
    case 'rawAction':
    case 'action':
      push({ type: 'action', action: turn.action });
      return { refused: false, readFiles: false };
    case 'parseEntries':
      push({
        type: 'action',
        action: await buildEntriesAction(context, input, input.message, turn.withAttachments),
      });
      return { refused: false, readFiles: turn.withAttachments };
    case 'text':
      mockTextEvents(turn.text).forEach(push);
      return { refused: false, readFiles: false };
  }
}

/**
 * 말랑이 대화 한 턴 (docs/pages/inner/cashbook-assistant.md 「대화 API」).
 *
 * 1. 요청 검사(assistant-guard) — 걸리면 `refusal`만 보내고 끝낸다.
 * 2. 첨부가 있으면 대화 모델을 거치지 않고 바로 내역 파싱. 파일 속 글자는 파서의 데이터로만 쓰인다.
 * 3. 첨부가 없으면 대화 모델을 부른다. 검사와 **동시에** 시작하되, 검사가 끝나기 전에는
 *    모델의 출력을 내보내지 않는다. 모델이 고른 도구는 검증해 `action`으로 보낸다.
 *
 * 인증과 사용량 차감은 호출 측이 한다. 실패하면 던진다(호출 측이 차감을 되돌린다).
 */
export async function runAssistantTurn(
  context: AssistantTurnContext,
  input: AssistantRequestData,
  push: Push
): Promise<AssistantTurnOutcome> {
  if (process.env.USE_AI_MOCK === 'true') return runMockTurn(context, input, push);

  const client = getOpenAIClient();
  const message = input.message.trim();
  const withAttachments = hasAttachments(input);

  if (withAttachments) {
    // 파일을 읽는 호출은 비싸고 오래 걸리므로 검사를 먼저 끝낸다. 걸리면 파일을 읽지 않는다.
    if (message) {
      const verdict = await checkAssistantRequest(client, { message, history: input.history });
      if (verdict.malicious) {
        push({ type: 'refusal' });
        return { refused: true, readFiles: false };
      }
    }
    push({ type: 'action', action: await buildEntriesAction(context, input, message, true) });
    return { refused: false, readFiles: true };
  }

  // 검사와 대화 모델을 함께 시작한다. 검사 결과가 나오기 전의 출력은 모아 두기만 한다.
  const guard: { state: 'pending' | 'passed' | 'blocked' | 'failed' } = { state: 'pending' };
  const guardPromise = checkAssistantRequest(client, { message, history: input.history });
  guardPromise.then(
    (verdict) => {
      guard.state = verdict.malicious ? 'blocked' : 'passed';
    },
    () => {
      guard.state = 'failed';
    }
  );

  const currency = await getCoupleCurrencyAdmin(context.coupleId);
  const stream = await client.responses.create({
    model: PARSE_MODEL,
    // 대화 내용을 OpenAI 측에 저장하지 않는다
    store: false,
    stream: true,
    max_output_tokens: 2000,
    reasoning: { effort: 'low' },
    instructions: buildAssistantInstructions({
      categories: input.categories,
      today: resolveToday(input.today),
      currency,
      locale: context.locale,
    }),
    input: buildAssistantInput(input.history, message),
    tools: ASSISTANT_TOOLS,
    tool_choice: 'auto',
    parallel_tool_calls: false,
  });

  let held = '';
  let sentText = false;
  let toolCall: { name: string; arguments: string } | null = null;
  const flush = () => {
    if (!held) return;
    push({ type: 'text', delta: held });
    held = '';
    sentText = true;
  };

  for await (const event of stream) {
    if (guard.state === 'blocked' || guard.state === 'failed') {
      stream.controller.abort();
      break;
    }
    if (event.type === 'response.output_text.delta') {
      held += event.delta;
      if (guard.state === 'passed') flush();
    } else if (
      event.type === 'response.output_item.done' &&
      event.item.type === 'function_call' &&
      !toolCall
    ) {
      toolCall = { name: event.item.name, arguments: event.item.arguments };
    }
  }

  // 검사가 실패하면(모델 오류) 여기서 던진다 — 검사 없이 처리하지 않는다
  const verdict = await guardPromise;
  if (verdict.malicious) {
    push({ type: 'refusal' });
    return { refused: true, readFiles: false };
  }

  if (toolCall) {
    // 도구를 부른 답에 딸린 글은 쓰지 않는다(브라우저가 카드와 정해진 문장으로 보여 준다)
    const result = toAssistantAction(toolCall.name, toolCall.arguments, currency);
    if (result.kind === 'invalid') {
      throw new Error(`[assistant] 도구 인자가 올바르지 않습니다: ${toolCall.name}`);
    }
    const action =
      result.kind === 'parseEntries'
        ? await buildEntriesAction(context, input, result.text.trim() || message, false)
        : result.action;
    push({ type: 'action', action });
    return { refused: false, readFiles: false };
  }

  flush();
  if (!sentText) throw new Error('[assistant] 빈 응답');
  return { refused: false, readFiles: false };
}
