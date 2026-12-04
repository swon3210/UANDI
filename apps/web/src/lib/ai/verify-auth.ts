import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminDb } from './firebase-admin';

type AuthResult = {
  uid: string;
  coupleId: string;
};

/**
 * API Route에서 Firebase Auth 토큰을 검증하고, 요청한 사람이 멤버인 커플의 coupleId를 반환한다.
 * 실패 시 적절한 에러 NextResponse를 반환한다.
 */
export async function verifyAuth(req: NextRequest): Promise<AuthResult | NextResponse> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 });
  }

  const token = authHeader.slice(7);

  try {
    const decoded = await adminAuth().verifyIdToken(token);
    const uid = decoded.uid;

    // Firestore에서 coupleId 조회
    const userDoc = await adminDb().collection('users').doc(uid).get();
    const coupleId = userDoc.data()?.coupleId as string | undefined;

    if (!coupleId) {
      return NextResponse.json({ error: '커플 연결이 필요합니다' }, { status: 403 });
    }

    // users 문서의 coupleId는 본인이 바꿀 수 있다(보안 규칙). 서버는 Admin SDK라 규칙을 거치지 않으므로
    // 그 값만 믿지 말고, 보안 규칙의 isCoupleMember와 같은 기준(커플의 memberUids)으로 다시 확인한다.
    const coupleDoc = await adminDb().collection('couples').doc(coupleId).get();
    const memberUids = coupleDoc.data()?.memberUids;
    if (!Array.isArray(memberUids) || !memberUids.includes(uid)) {
      return NextResponse.json({ error: '커플 멤버가 아닙니다' }, { status: 403 });
    }

    return { uid, coupleId };
  } catch {
    return NextResponse.json({ error: '유효하지 않은 토큰입니다' }, { status: 401 });
  }
}
