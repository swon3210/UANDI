'use client';

import { useEffect } from 'react';
import { useSetAtom } from 'jotai';
import { isGateExemptPath } from '@/lib/app-gate';
import { onAuthStateChanged, signOut } from '@/lib/firebase/auth';
import { isAppClient } from '@/lib/native';
import { PREVIEW_ACCESS_PATH } from '@/lib/preview-access';
import { requestPreviewAccess } from '@/services/preview-access';
import { previewAccessStatusAtom } from '@/stores/preview-access.store';

/** 확인하지 않는 경로: 게이트 면제 경로(/get-app·/admin·공개 페이지)와 플로팅 버블 */
function isUnguardedPath(pathname: string): boolean {
  if (pathname === PREVIEW_ACCESS_PATH) return false;
  return isGateExemptPath(pathname) || pathname.startsWith('/overlay/');
}

/**
 * 프리뷰 배포에서, 브라우저로 로그인한 계정이 등록된 테스터인지 로그인 상태가 생길 때마다 확인한다
 * (docs/pages/08-get-app.md 「프리뷰 테스터 입장」). 프리뷰 테스터 입장이 켜져 있을 때만 마운트한다.
 *
 * 게이트 통과 쿠키는 "이 브라우저"를 통과시킬 뿐이라, 통과한 브라우저에서 다른 계정으로 로그인하는 것은
 * 여기서 막는다. 거절되면 로그아웃하고 입장 페이지로 보낸다. 앱(WebView) 안에서는 아무것도 하지 않는다.
 */
export function PreviewAccessGuard(): null {
  const setStatus = useSetAtom(previewAccessStatusAtom);

  useEffect(() => {
    if (isAppClient()) return;

    // 가장 최근 콜백의 uid — 확인하는 사이 로그아웃·계정 전환이 있으면 늦게 온 결과를 버린다
    let latestUid: string | null = null;

    return onAuthStateChanged(async (firebaseUser) => {
      latestUid = firebaseUser?.uid ?? null;
      if (!firebaseUser) {
        setStatus('idle');
        return;
      }
      if (isUnguardedPath(window.location.pathname)) return;

      setStatus('checking');
      const result = await firebaseUser
        .getIdToken()
        .then(requestPreviewAccess)
        .catch(() => 'error' as const);
      if (latestUid !== firebaseUser.uid) return;

      if (result === 'denied') {
        await signOut().catch(() => {});
        // 쿠키가 지워졌으므로 앱 화면에 머물 수 없다. 전체 이동으로 입장 페이지를 다시 연다.
        window.location.replace(`${PREVIEW_ACCESS_PATH}?denied=1`);
        return;
      }
      setStatus(result);
    });
  }, [setStatus]);

  return null;
}
