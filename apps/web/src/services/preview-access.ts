export type PreviewAccessResult = 'allowed' | 'denied' | 'error';

/**
 * 이 계정이 프리뷰 테스터인지 서버에 확인한다(`POST /api/preview-access`).
 * 허용되면 서버가 게이트 통과 쿠키를 심는다. 거절(403)과 그 밖의 실패(네트워크·서버 오류)를 구분한다 —
 * 실패를 거절로 다루면 일시 오류에 로그아웃돼 버린다.
 */
export async function requestPreviewAccess(idToken: string): Promise<PreviewAccessResult> {
  try {
    const res = await fetch('/api/preview-access', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (res.ok) return 'allowed';
    return res.status === 403 ? 'denied' : 'error';
  } catch {
    return 'error';
  }
}
