import { NextRequest, NextResponse } from 'next/server';
import { fetchGaReport, GaError } from '@/lib/admin/ga-client';
import { verifyAdminEmail } from '@/lib/admin/verify-admin-email';
import type { AdminGaResponse } from '@/services/admin-metrics';

// 핵심 지표와 같은 7일의 GA4 값 — ADMIN_EMAILS 계정만(docs/pages/11-admin-metrics.md).
export async function GET(req: NextRequest) {
  const result = await verifyAdminEmail(req);
  if (result instanceof NextResponse) return result;

  const to = req.nextUrl.searchParams.get('to') ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(to) || Number.isNaN(Date.parse(to))) {
    return NextResponse.json({ error: '날짜가 올바르지 않습니다' }, { status: 400 });
  }

  try {
    const body: AdminGaResponse = { report: await fetchGaReport(to) };
    return NextResponse.json(body);
  } catch (error) {
    if (!(error instanceof GaError)) console.error('[ga] 조회 실패', error);
    return NextResponse.json(
      { error: error instanceof GaError ? error.message : 'GA 값을 불러오지 못했어요' },
      { status: 502 }
    );
  }
}
