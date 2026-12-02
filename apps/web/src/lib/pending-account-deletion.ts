// Apple 계정 탈퇴의 "재인증 대기" 표식 — docs/04-auth-flow.md 「Apple 계정 연결 끊기」.
// 인앱 WebView 에서는 Apple 재인증이 리다이렉트라 페이지를 떠났다 돌아온다. 떠나기 전에 표식을 남기고,
// 돌아왔을 때 표식이 있고 재인증 결과가 맞을 때만 탈퇴를 이어서 처리한다.
// 표식은 한 번만 쓴다(읽는 순간 지운다). 탭을 닫으면 사라지도록 sessionStorage 에 둔다.

const KEY = 'uandi:pendingAccountDeletion';
/** 표식 유효 시간. 이보다 오래된 표식으로는 탈퇴를 이어가지 않는다 */
const MAX_AGE_MS = 10 * 60 * 1000;

export type PendingAccountDeletion = { uid: string; at: number };

export function markPendingAccountDeletion(uid: string): void {
  const marker: PendingAccountDeletion = { uid, at: Date.now() };
  window.sessionStorage.setItem(KEY, JSON.stringify(marker));
}

export function clearPendingAccountDeletion(): void {
  window.sessionStorage.removeItem(KEY);
}

/** 표식을 읽고 바로 지운다. 없거나 형식이 깨졌으면 null */
export function takePendingAccountDeletion(): PendingAccountDeletion | null {
  if (typeof window === 'undefined') return null;
  const raw = window.sessionStorage.getItem(KEY);
  if (raw === null) return null;
  clearPendingAccountDeletion();
  try {
    const parsed = JSON.parse(raw) as Partial<PendingAccountDeletion>;
    if (typeof parsed.uid !== 'string' || typeof parsed.at !== 'number') return null;
    return { uid: parsed.uid, at: parsed.at };
  } catch {
    return null;
  }
}

/** 표식이 이 계정(uid)의 것이고 아직 유효한지 */
export function isPendingAccountDeletionFor(
  marker: PendingAccountDeletion,
  uid: string,
  now: number = Date.now()
): boolean {
  return marker.uid === uid && now - marker.at >= 0 && now - marker.at <= MAX_AGE_MS;
}
