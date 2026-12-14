import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/ai/verify-auth';
import { checkAndIncrementUsage, refundUsage } from '@/lib/ai/rate-limit';
import { MockReceiptFailure, parseReceiptInputSchema } from '@/lib/ai/parse-receipt-core';
import { runParseReceipt } from '@/lib/ai/parse-receipt-run';
import { getRequestLocale } from '@/lib/ai/request-locale';

// 영수증 사진 1장을 읽는다. 긴 영수증은 오래 걸릴 수 있어 실행 시간 상한을 밝혀 둔다.
export const maxDuration = 120;

/** 영수증 품목 읽기 — 내역 나누기 시트를 채운다(docs/pages/inner/cashbook-split.md 「2단계」). */
export async function POST(req: NextRequest) {
  const authResult = await verifyAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  const locale = getRequestLocale(req);

  const body: unknown = await req.json().catch(() => null);
  const parsed = parseReceiptInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const allowed = await checkAndIncrementUsage(authResult.coupleId);
  if (!allowed) {
    return NextResponse.json({ error: 'Daily usage limit exceeded' }, { status: 429 });
  }

  try {
    const result = await runParseReceipt({ coupleId: authResult.coupleId, locale }, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    if (!(error instanceof MockReceiptFailure)) {
      console.error('[parse-receipt] AI call failed:', error);
    }
    // 아무것도 돌려주지 못했으니 방금 차감한 사용 횟수를 되돌린다.
    await refundUsage(authResult.coupleId);
    return NextResponse.json(
      { error: 'AI service temporarily unavailable' },
      { status: 500 }
    );
  }
}
