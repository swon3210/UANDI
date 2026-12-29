import { NextRequest, NextResponse } from 'next/server';
import { measureCoreMetrics } from '@/lib/admin/measure-core-metrics';

// 매일 밤 핵심 지표를 재서 저장한다(vercel.json crons, docs/pages/11-admin-metrics.md).
// Vercel 이 CRON_SECRET 을 Authorization 헤더로 보낸다. 값이 없으면 아무도 부를 수 없다.
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 });
  }
  const { date, info } = await measureCoreMetrics();
  return NextResponse.json({ date, reads: info.reads });
}
