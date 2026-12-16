import type { CurrencyCode } from '@uandi/cashbook-core';
import type OpenAI from 'openai';
import type { ResponseInputItem, ResponseOutputItem } from 'openai/resources/responses/responses';
import type { CashbookDestination } from '@/lib/cashbook-routes';
import type { Locale } from '@/lib/locale';
import type {
  AssistantAction,
  AssistantEntryList,
  AssistantStreamEvent,
} from '@/lib/assistant/protocol';
import { checkAssistantRequest } from './assistant-guard';
import { decideMockTurn, mockReadAnswer, mockTextEvents } from './assistant-mock';
import {
  buildAssistantInput,
  buildAssistantInstructions,
  type AssistantParseRules,
} from './assistant-prompt';
import { getAiPreferences } from './preferences-store';
import { hasAttachments, type AssistantRequestData } from './assistant-request';
import { ASSISTANT_READ_TOOLS, ASSISTANT_TOOLS, toAssistantAction } from './assistant-tools';
import { isReadTool, type ReadToolName } from './assistant-data-core';
import { DEFAULT_UTC_OFFSET_MINUTES, runReadTool, type ReadContext } from './assistant-data';
import { getCoupleCurrencyAdmin } from './couple-currency';
import { getOpenAIClient } from './openai';
import { PARSE_MODEL, resolveToday } from './parse-entries-core';
import { parseEntriesInputSchema, runParseEntries } from './parse-entries-run';

export type AssistantTurnContext = {
  coupleId: string;
  /** 말하는 사람 */
  uid: string;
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
 *
 * 첨부를 읽는 동안에는 한 장(쪽)을 마칠 때마다 `progress`를 내보낸다 — 여러 장이면 결과가 나올 때까지
 * 오래 걸려, 얼마나 읽었는지 보여 주지 않으면 멈춘 것처럼 보인다.
 */
async function buildEntriesAction(
  context: AssistantTurnContext,
  input: AssistantRequestData,
  text: string,
  withAttachments: boolean,
  push: Push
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
    // 나눌 영수증은 글로 쓴 내역에도 붙일 수 있다
    ...(input.receiptImages?.length ? { receiptImages: input.receiptImages } : {}),
    categoryHints: input.categoryHints,
    today: input.today,
  });
  if (!parseInput.success) throw new Error('[assistant] 내역 파싱 입력이 올바르지 않습니다');

  const output = await runParseEntries(context, parseInput.data, {
    onProgress: (done, total) => push({ type: 'progress', done, total }),
  });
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
    ...(output.receipt ? { receipt: output.receipt } : {}),
    ...(output.receiptStatus ? { receiptStatus: output.receiptStatus } : {}),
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
        action: await buildEntriesAction(context, input, input.message, turn.withAttachments, push),
      });
      return { refused: false, readFiles: turn.withAttachments };
    case 'read': {
      const today = resolveToday(input.today);
      const result = await runReadTool(
        {
          coupleId: context.coupleId,
          uid: context.uid,
          today,
          utcOffsetMinutes: input.utcOffsetMinutes ?? DEFAULT_UTC_OFFSET_MINUTES,
          currency: await getCoupleCurrencyAdmin(context.coupleId),
          locale: context.locale,
        },
        turn.tool,
        JSON.stringify(turn.args)
      );
      mockTextEvents(mockReadAnswer(turn.tool, result.output)).forEach(push);
      if (result.destination) {
        push({
          type: 'action',
          action: {
            type: 'showDetails',
            destination: result.destination,
            ...(result.list ? { list: result.list } : {}),
          },
        });
      }
      return { refused: false, readFiles: false };
    }
    case 'text':
      mockTextEvents(turn.text).forEach(push);
      return { refused: false, readFiles: false };
  }
}

/** 대화 모델이 한 턴에 내린 결정 (첨부가 없는 턴) */
export type AssistantDecision =
  /** 요청 검사에 걸렸다 */
  | { kind: 'refused' }
  /**
   * 글로 답했다(되묻기·사양·데이터를 읽고 한 답). 글은 `push`로 이미 내보냈다.
   * 데이터를 읽고 답했으면 `details`에 마지막으로 읽은 데이터의 화면이 온다.
   */
  | { kind: 'text'; details: CashbookDestination | null; list?: AssistantEntryList }
  /** 브라우저에 보낼 동작 */
  | { kind: 'action'; action: AssistantAction }
  /** 내역 파싱이 필요하다 */
  | { kind: 'parseEntries'; text: string };

/** 한 턴에서 읽기 도구를 부를 수 있는 횟수. 넘으면 읽기 도구 없이 답하게 한다 */
export const ASSISTANT_READ_ROUNDS_MAX = 3;

type ReadTool = (
  name: ReadToolName,
  rawArgs: string
) => Promise<{
  output: Record<string, unknown>;
  destination: CashbookDestination | null;
  list?: AssistantEntryList;
}>;

/**
 * 요청 검사와 대화 모델을 돌려 이번 턴에 무엇을 할지 정한다.
 *
 * 검사와 모델을 **동시에** 시작하되, 검사가 끝나기 전에는 모델의 출력을 내보내지 않는다.
 * 모델이 읽기 도구(read_*)를 부르면 검사가 통과한 뒤에만 `read`로 이 커플의 데이터를 읽어 결과를 다시 넣고,
 * 모델을 한 번 더 부른다(최대 ASSISTANT_READ_ROUNDS_MAX번). 다른 도구는 종결 동작이다.
 * 검사나 모델이 실패하거나, 모델이 쓸 수 없는 도구 인자를 주면 던진다.
 */
export async function decideAssistantTurn(
  client: OpenAI,
  options: {
    message: string;
    history: AssistantRequestData['history'];
    categories: AssistantRequestData['categories'];
    /** 지금의 분류 규칙·송금 키워드(AI 설정) */
    parseRules?: AssistantParseRules;
    today: string;
    currency: CurrencyCode;
    locale: Locale;
    /** 읽기 도구 실행기. 없으면 읽기 도구를 주지 않는다 */
    read?: ReadTool;
  },
  push: Push
): Promise<AssistantDecision> {
  const { message, history, currency, read } = options;

  // 검사 결과가 나오기 전의 출력은 모아 두기만 한다.
  const guard: { state: 'pending' | 'passed' | 'blocked' | 'failed' } = { state: 'pending' };
  const guardPromise = checkAssistantRequest(client, { message, history });
  guardPromise.then(
    (verdict) => {
      guard.state = verdict.malicious ? 'blocked' : 'passed';
    },
    () => {
      guard.state = 'failed';
    }
  );

  const instructions = buildAssistantInstructions({
    categories: options.categories,
    parseRules: options.parseRules,
    today: options.today,
    currency,
    locale: options.locale,
  });
  let input: ResponseInputItem[] = buildAssistantInput(history, message);
  let details: CashbookDestination | null = null;
  let list: AssistantEntryList | undefined;

  let held = '';
  let sentText = false;
  const flush = () => {
    if (!held) return;
    push({ type: 'text', delta: held });
    held = '';
    sentText = true;
  };

  for (let round = 0; ; round += 1) {
    const canRead = !!read && round < ASSISTANT_READ_ROUNDS_MAX;
    const stream = await client.responses.create({
      model: PARSE_MODEL,
      // 대화 내용을 OpenAI 측에 저장하지 않는다. 그래서 도구 결과를 넣고 다시 부를 때
      // 앞 출력(추론 포함)을 직접 넘긴다 — 추론은 암호화된 채로만 받는다.
      store: false,
      include: ['reasoning.encrypted_content'],
      stream: true,
      max_output_tokens: 2000,
      reasoning: { effort: 'low' },
      instructions,
      input,
      tools: canRead ? [...ASSISTANT_TOOLS, ...ASSISTANT_READ_TOOLS] : ASSISTANT_TOOLS,
      tool_choice: 'auto',
      parallel_tool_calls: false,
    });

    let toolCall: { name: string; arguments: string; callId: string } | null = null;
    let output: ResponseOutputItem[] = [];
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
        toolCall = {
          name: event.item.name,
          arguments: event.item.arguments,
          callId: event.item.call_id,
        };
      } else if (event.type === 'response.completed') {
        output = event.response.output;
      }
    }

    // 검사가 실패하면(모델 오류) 여기서 던진다 — 검사 없이 처리하지 않는다
    const verdict = await guardPromise;
    if (verdict.malicious) return { kind: 'refused' };

    if (toolCall && isReadTool(toolCall.name)) {
      if (!canRead || !read) {
        throw new Error(`[assistant] read tool not offered: ${toolCall.name}`);
      }
      const result = await read(toolCall.name, toolCall.arguments);
      if (result.destination) details = result.destination;
      // 화면은 마지막으로 읽은 것, 목록은 마지막으로 읽은 내역(합계·예산을 이어 읽어도 남긴다)
      if (result.list) list = result.list;
      // 읽기 전에 쓴 글("확인해 볼게요")이 있으면 답과 붙지 않게 줄을 띄운다
      flush();
      if (sentText) push({ type: 'text', delta: '\n' });
      input = [
        ...input,
        ...(output as ResponseInputItem[]),
        {
          type: 'function_call_output',
          call_id: toolCall.callId,
          output: JSON.stringify(result.output),
        },
      ];
      continue;
    }

    if (toolCall) {
      // 도구를 부른 답에 딸린 글은 쓰지 않는다(브라우저가 카드와 정해진 문장으로 보여 준다)
      const result = toAssistantAction(toolCall.name, toolCall.arguments, currency);
      if (result.kind === 'invalid') {
        // 어느 인자가 걸렸는지 남긴다(값은 제외). 화면에는 "처리하지 못했어요"만 보여서 로그가 유일한 단서다.
        throw new Error(
          `[assistant] invalid tool arguments: ${toolCall.name} (${result.issues.join(', ') || 'unknown'})`
        );
      }
      return result.kind === 'parseEntries'
        ? { kind: 'parseEntries', text: result.text }
        : { kind: 'action', action: result.action };
    }

    flush();
    if (!sentText) throw new Error('[assistant] empty response');
    return { kind: 'text', details, ...(list ? { list } : {}) };
  }
}

/**
 * 말랑이 대화 한 턴 (docs/pages/inner/cashbook-assistant.md 「대화 API」).
 *
 * 1. 요청 검사(assistant-guard) — 걸리면 `refusal`만 보내고 끝낸다.
 * 2. 첨부가 있으면 대화 모델을 거치지 않고 바로 내역 파싱. 파일 속 글자는 파서의 데이터로만 쓰인다.
 * 3. 첨부가 없으면 대화 모델을 부른다(`decideAssistantTurn`). 모델이 고른 도구는 검증해 `action`으로 보낸다.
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
    push({ type: 'action', action: await buildEntriesAction(context, input, message, true, push) });
    return { refused: false, readFiles: true };
  }

  const [currency, preferences] = await Promise.all([
    getCoupleCurrencyAdmin(context.coupleId),
    getAiPreferences(context.coupleId),
  ]);
  const today = resolveToday(input.today);
  const readContext: ReadContext = {
    coupleId: context.coupleId,
    uid: context.uid,
    today,
    utcOffsetMinutes: input.utcOffsetMinutes ?? DEFAULT_UTC_OFFSET_MINUTES,
    currency,
    locale: context.locale,
  };
  const decision = await decideAssistantTurn(
    client,
    {
      message,
      history: input.history,
      categories: input.categories,
      parseRules: {
        categoryRules: preferences.parseEntries.categoryRules,
        transferKeywords: preferences.parseEntries.transferKeywords,
      },
      today,
      currency,
      locale: context.locale,
      read: (name, rawArgs) => runReadTool(readContext, name, rawArgs),
    },
    push
  );
  switch (decision.kind) {
    case 'refused':
      push({ type: 'refusal' });
      return { refused: true, readFiles: false };
    case 'parseEntries':
      push({
        type: 'action',
        action: await buildEntriesAction(
          context,
          input,
          decision.text.trim() || message,
          false,
          push
        ),
      });
      return { refused: false, readFiles: false };
    case 'action':
      push({ type: 'action', action: decision.action });
      return { refused: false, readFiles: false };
    case 'text':
      if (decision.details) {
        push({
          type: 'action',
          action: {
            type: 'showDetails',
            destination: decision.details,
            ...(decision.list ? { list: decision.list } : {}),
          },
        });
      }
      return { refused: false, readFiles: false };
  }
}
