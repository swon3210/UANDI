import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/ai/verify-auth';
import { checkAndIncrementUsage, refundUsage } from '@/lib/ai/rate-limit';
import { AllParseCallsFailedError, logRejectedParseRequest } from '@/lib/ai/parse-entries-core';
import { parseEntriesInputSchema, runParseEntries } from '@/lib/ai/parse-entries-run';
import { getRequestLocale } from '@/lib/ai/request-locale';

// 사진·PDF 여러 장을 읽으면 오래 걸린다. 플랫폼 기본값에 맡기지 않고 실행 시간 상한을 밝혀 둔다.
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const authResult = await verifyAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  // 응답은 사용자가 보고 있는 언어로(docs/10-i18n.md 「AI 응답 언어」)
  const locale = getRequestLocale(req);

  // 본문이 비었거나 JSON이 아니면(전송 중 끊긴 요청 등) 500 대신 400으로 답한다
  const body: unknown = await req.json().catch(() => null);
  const parsed = parseEntriesInputSchema.safeParse(body);
  if (!parsed.success) {
    // 어느 필드가 걸렸는지 남긴다(값은 제외). 앱에서는 응답 본문을 볼 수 없어 로그가 유일한 단서다.
    logRejectedParseRequest(body === null ? undefined : parsed.error);
    return NextResponse.json(
      { error: '잘못된 요청입니다', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const allowed = await checkAndIncrementUsage(authResult.coupleId);
  if (!allowed) {
    return NextResponse.json({ error: '일일 사용 한도를 초과했습니다' }, { status: 429 });
  }

  try {
    // 파싱 자체(프롬프트 구성·첨부별 호출·결과 합치기)는 runParseEntries가 한다.
    const result = await runParseEntries({ coupleId: authResult.coupleId, locale }, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    // 첨부별 호출 실패는 runParseEntries가 이미 남겼다. 그 밖의 오류(설정 조회 등)만 여기서 남긴다.
    if (!(error instanceof AllParseCallsFailedError)) {
      console.error('[parse-entries] AI 호출 실패:', error);
    }
    // 아무것도 돌려주지 못했으니 방금 차감한 사용 횟수를 되돌린다.
    await refundUsage(authResult.coupleId);
    return NextResponse.json(
      { error: 'AI 서비스에 일시적인 문제가 발생했습니다' },
      { status: 500 }
    );
  }
}
