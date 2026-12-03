import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/ai/firebase-admin';
import {
  PREVIEW_ACCESS_COOKIE,
  PREVIEW_ACCESS_MAX_AGE,
  isPreviewAccessEnabled,
  isPreviewAllowedEmail,
} from '@/lib/preview-access';

/**
 * 프리뷰 테스터 확인 (docs/pages/08-get-app.md 「프리뷰 테스터 입장」).
 *
 * ID 토큰의 이메일이 PREVIEW_ALLOWED_EMAILS 에 있으면 게이트를 통과시키는 쿠키를 발급하고,
 * 아니면 403 과 함께 쿠키를 지운다. 프리뷰 테스터 입장이 꺼져 있으면(프로덕션 포함) 없는 경로다.
 */
export async function POST(req: NextRequest) {
  if (!isPreviewAccessEnabled()) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  let decoded: Awaited<ReturnType<ReturnType<typeof adminAuth>['verifyIdToken']>>;
  try {
    decoded = await adminAuth().verifyIdToken(authHeader.slice(7));
  } catch {
    return NextResponse.json({ error: 'invalid_token' }, { status: 401 });
  }

  // 에뮬레이터의 이메일/비밀번호 테스트 계정은 email_verified 가 false 다
  const verified =
    decoded.email_verified === true || process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === 'true';
  if (!verified || !isPreviewAllowedEmail(decoded.email)) {
    const denied = NextResponse.json({ error: 'not_allowed' }, { status: 403 });
    denied.cookies.set({ name: PREVIEW_ACCESS_COOKIE, value: '', path: '/', maxAge: 0 });
    return denied;
  }

  const allowed = NextResponse.json({ ok: true });
  allowed.cookies.set({
    name: PREVIEW_ACCESS_COOKIE,
    value: '1',
    path: '/',
    maxAge: PREVIEW_ACCESS_MAX_AGE,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
  return allowed;
}
