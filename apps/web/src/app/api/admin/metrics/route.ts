import { NextRequest, NextResponse } from 'next/server';
import { measureCoreMetrics, MeasureError, SNAPSHOTS } from '@/lib/admin/measure-core-metrics';
import { verifyAdminEmail } from '@/lib/admin/verify-admin-email';
import { adminDb } from '@/lib/ai/firebase-admin';
import type { AdminMetricsResponse, CoreMetricsSnapshot } from '@/services/admin-metrics';

// 어드민 지표 — ADMIN_EMAILS 계정만(docs/pages/11-admin-metrics.md).
export const maxDuration = 60;

const TREND_DAYS = 90;

/** 저장된 값만 읽는다. */
export async function GET(req: NextRequest) {
  const result = await verifyAdminEmail(req);
  if (result instanceof NextResponse) return result;

  const snap = await adminDb()
    .collection(SNAPSHOTS)
    .orderBy('date', 'desc')
    .limit(TREND_DAYS)
    .get();
  const snapshots = snap.docs.map((d) => d.data() as CoreMetricsSnapshot);
  const body: AdminMetricsResponse = {
    latest: snapshots[0] ?? null,
    trend: snapshots.map((s) => ({ date: s.date, alive: s.alive.all })).reverse(),
  };
  return NextResponse.json(body);
}

/** 지금 재서 오늘 값을 덮어쓴다. */
export async function POST(req: NextRequest) {
  const result = await verifyAdminEmail(req);
  if (result instanceof NextResponse) return result;

  try {
    return NextResponse.json({ latest: await measureCoreMetrics() });
  } catch (error) {
    console.error('[metrics] 측정 실패', error);
    return NextResponse.json(
      { error: error instanceof MeasureError ? error.message : '지표를 재지 못했어요' },
      { status: 500 }
    );
  }
}
