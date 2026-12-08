import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDb } from '@/lib/firebase/config';
import type { Nudge, NudgeStatus } from '@/types';

/** 콕 찌르기 재발송 쿨다운(ms). 마지막 발송 후 이 시간이 지나야 다시 보낼 수 있다. */
export const NUDGE_COOLDOWN_MS = 30 * 60 * 1000; // 30분

function nudgesCol(coupleId: string) {
  return collection(getDb(), `couples/${coupleId}/nudges`);
}

/**
 * 파트너에게 마지막으로 보낸 넛지 1건을 반환한다(상태 무관). 없으면 null.
 * 시간 기반 쿨다운 가드에 사용 — 상대의 응답 여부가 아니라 마지막 발송 시각으로 판단한다.
 * (상대가 푸시를 못 받거나 응답하지 못해도 쿨다운이 지나면 다시 보낼 수 있다.)
 */
export async function getLatestNudgeForPartner(
  coupleId: string,
  fromUid: string,
  toUid: string
): Promise<Nudge | null> {
  const snap = await getDocs(
    query(
      nudgesCol(coupleId),
      where('fromUid', '==', fromUid),
      where('toUid', '==', toUid),
      orderBy('createdAt', 'desc'),
      limit(1)
    )
  );
  const first = snap.docs[0];
  return first ? ({ ...(first.data() as Omit<Nudge, 'id'>), id: first.id } as Nudge) : null;
}

/**
 * 마지막 발송 이후 남은 쿨다운(ms). 넛지가 없거나 쿨다운이 지났으면 0.
 * createdAt이 아직 서버에서 확정되지 않았으면(null) 쿨다운 없음으로 본다.
 */
export function nudgeCooldownRemainingMs(latest: Nudge | null, nowMs: number): number {
  const createdMs = latest?.createdAt?.toMillis?.();
  if (!createdMs) return 0;
  return Math.max(0, NUDGE_COOLDOWN_MS - (nowMs - createdMs));
}

/**
 * 가계부 입력 요청 넛지를 생성한다. 생성 시 Cloud Function이 파트너에게 FCM 푸시를 보낸다.
 * message는 프리셋 문구 또는 커스텀 한 줄(빈 문자열 허용).
 */
/** 한 번에 구독·응답하는 `pending` 넛지 수. 쿨다운이 30분이라 이만큼 쌓이는 일은 드물다. */
const RECEIVED_NUDGE_LIMIT = 20;

/**
 * 나에게 온 `pending` 넛지를 최신순으로 실시간 구독한다(없으면 빈 배열).
 * 대시보드 "받은 콕 찌르기" 카드용 — 푸시가 오지 않는 환경에서도 요청을 앱 안에서 보여준다.
 * 카드는 맨 앞(가장 최근) 한 건만 보여 주고, 응답은 받은 것 전부에 한다. 한 건만 응답하면
 * 응답하지 않고 쌓인 예전 요청이 뒤이어 올라와 알림이 사라지지 않는다(2026-12 문의).
 * 복합 인덱스: nudges (toUid ASC, status ASC, createdAt DESC).
 */
export function subscribeToReceivedNudges(
  coupleId: string,
  toUid: string,
  onChange: (nudges: Nudge[]) => void
): Unsubscribe {
  const q = query(
    nudgesCol(coupleId),
    where('toUid', '==', toUid),
    where('status', '==', 'pending'),
    orderBy('createdAt', 'desc'),
    limit(RECEIVED_NUDGE_LIMIT)
  );
  return onSnapshot(q, (snap) => {
    onChange(snap.docs.map((d) => ({ ...(d.data() as Omit<Nudge, 'id'>), id: d.id }) as Nudge));
  });
}

/**
 * 받은 넛지들에 한꺼번에 응답한다(seen / dismissed / done). 규칙상 status·respondedAt만 바꿀 수 있다.
 */
export async function respondToNudges(
  coupleId: string,
  nudgeIds: string[],
  status: Exclude<NudgeStatus, 'pending'>
): Promise<void> {
  if (nudgeIds.length === 0) return;
  const batch = writeBatch(getDb());
  for (const nudgeId of nudgeIds) {
    batch.update(doc(nudgesCol(coupleId), nudgeId), { status, respondedAt: serverTimestamp() });
  }
  await batch.commit();
}

export async function sendNudge(params: {
  coupleId: string;
  fromUid: string;
  toUid: string;
  message: string;
}): Promise<string> {
  const { coupleId, fromUid, toUid, message } = params;
  const ref = await addDoc(nudgesCol(coupleId), {
    coupleId,
    fromUid,
    toUid,
    type: 'record-request',
    message,
    status: 'pending',
    createdAt: serverTimestamp(),
    respondedAt: null,
  });
  return ref.id;
}
