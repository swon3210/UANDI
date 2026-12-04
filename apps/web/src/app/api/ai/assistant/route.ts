import { NextRequest, NextResponse } from 'next/server';
import { ASSISTANT_STREAM_CONTENT_TYPE, type AssistantStreamEvent } from '@/lib/assistant/protocol';
import { assistantRequestSchema, hasAttachments } from '@/lib/ai/assistant-request';
import { runAssistantTurn } from '@/lib/ai/assistant-run';
import { AllParseCallsFailedError } from '@/lib/ai/parse-entries-core';
import { checkAndIncrementUsage, refundUsage } from '@/lib/ai/rate-limit';
import { getRequestLocale } from '@/lib/ai/request-locale';
import { startStreamHeartbeat } from '@/lib/ai/stream-heartbeat';
import { verifyAuth } from '@/lib/ai/verify-auth';

// 사진·PDF 여러 장을 읽는 턴은 오래 걸린다. 플랫폼 기본값에 맡기지 않고 실행 시간 상한을 밝혀 둔다.
export const maxDuration = 300;

/**
 * 말랑이 대화 한 턴 (docs/pages/inner/cashbook-assistant.md 「대화 API」).
 *
 * 응답은 한 줄에 JSON 하나씩 흘려보낸다(`AssistantStreamEvent`). 서버는 모델이 고른 동작을 돌려줄 뿐이고
 * 가계부 쓰기·페이지 이동은 브라우저가 한다.
 *
 * 사용량: 턴마다 대화 한도(chat)를 1회 쓰고, 사진·PDF를 읽는 턴은 기존 AI 한도(ai)도 1회 쓴다.
 */
export async function POST(req: NextRequest) {
  const authResult = await verifyAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  const { uid, coupleId } = authResult;
  const locale = getRequestLocale(req);

  const body: unknown = await req.json().catch(() => null);
  const parsed = assistantRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const input = parsed.data;
  const readsFiles = hasAttachments(input);

  if (!(await checkAndIncrementUsage(coupleId, 'chat'))) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  if (readsFiles && !(await checkAndIncrementUsage(coupleId, 'ai'))) {
    await refundUsage(coupleId, 'chat');
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const push = (event: AssistantStreamEvent) =>
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      // 파일을 읽는 동안에는 보낼 내용이 없다 — 연결이 끊기지 않게 빈 줄을 흘려보낸다
      const stopHeartbeat = startStreamHeartbeat(() => controller.enqueue(encoder.encode('\n')));
      try {
        const outcome = await runAssistantTurn({ uid, coupleId, locale }, input, push);
        // 검사에 걸려 파일을 읽지 않았으면 파일 읽기 몫은 되돌린다
        if (readsFiles && !outcome.readFiles) await refundUsage(coupleId, 'ai');
        push({ type: 'done' });
      } catch (error) {
        // 첨부별 호출 실패는 runParseEntries가 이미 남겼다
        if (!(error instanceof AllParseCallsFailedError)) {
          console.error('[assistant] turn failed:', error);
        }
        // 사용자가 아무것도 얻지 못했으니 차감한 횟수를 되돌린다
        await refundUsage(coupleId, 'chat');
        if (readsFiles) await refundUsage(coupleId, 'ai');
        push({ type: 'error' });
      } finally {
        stopHeartbeat();
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': ASSISTANT_STREAM_CONTENT_TYPE,
      'Cache-Control': 'no-cache, no-transform',
    },
  });
}
