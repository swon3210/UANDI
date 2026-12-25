'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useSetAtom } from 'jotai';
import { useQueryClient } from '@tanstack/react-query';
import { WifiOff } from 'lucide-react';
import { Button, EmptyState, FullScreenSpinner } from '@uandi/ui';
import { onAuthStateChanged, getRedirectSignInResult } from '@/lib/firebase/auth';
import { setAuthCookie } from '@/lib/auth-cookie';
import { getActiveLocale, setLocaleCookie } from '@/lib/locale';
import { signUpMethod, trackEvent } from '@/lib/analytics';
import { isRestorablePath, loadSnapshot, restoreQueries } from '@/lib/session-snapshot';
import { userAtom, userRestoredAtom } from '@/stores/auth.store';
import { useAccountDeletionResume } from '@/hooks/useAccountDeletionResume';
import {
  createUserDocumentIfAbsent,
  getOwnUserDocumentWithRetry,
  updateUserDocument,
} from '@/services/user';
import type { User } from '@/types';

// Firebase onAuthStateChanged를 구독하고 userAtom을 업데이트하는 초기화 컴포넌트.
// layout.tsx > Providers > AuthInit 순서로 마운트됩니다.
export function AuthInit() {
  const setUser = useSetAtom(userAtom);
  const setUserRestored = useSetAtom(userRestoredAtom);
  const queryClient = useQueryClient();
  const router = useRouter();
  const t = useTranslations('common.loadFailed');
  // 내 users 문서를 끝내 못 읽었을 때 — 신규 가입으로 착각해 문서를 만들지 않고 재시도 화면을 띄운다
  const [loadFailed, setLoadFailed] = useState(false);
  // Apple 재인증(리다이렉트)에서 돌아온 탈퇴를 이어서 처리한다 (docs/04-auth-flow.md 「Apple 계정 연결 끊기」)
  const { isResuming: isResumingDeletion, resume: resumeAccountDeletion } =
    useAccountDeletionResume();

  useEffect(() => {
    // 인앱 WebView(signInWithRedirect) 복귀 시 리다이렉트 로그인 결과를 완료 처리한다.
    // 실패를 조용히 삼키지 않도록 에러를 로깅한다(예: iOS 애플 로그인 실패 원인 추적).
    // 탈퇴 전 Apple 재인증에서 돌아온 경우에는 그 결과로 탈퇴를 이어서 처리한다
    // (탈퇴 대기 표식이 없으면 아무것도 하지 않는다. 에러·결과 없음은 "재인증 미완료"로 본다).
    getRedirectSignInResult().then(
      (result) => resumeAccountDeletion(result),
      (e) => {
        console.error('[AuthInit] getRedirectResult ERROR:', e);
        return resumeAccountDeletion(null);
      }
    );

    // 가장 최근 콜백의 uid. 사용자 문서를 읽는 사이 로그아웃(또는 계정 전환)되면 늦게 끝난 이전
    // 콜백이 상태를 덮어쓰지 않게 한다. (예: /get-app 의 브라우저 세션 정리가 로드 도중 로그아웃하면
    // 권한 없는 읽기가 실패해, 이미 로그아웃된 화면에 "계정 정보를 불러오지 못했어요"가 남았다.)
    let latestUid: string | null = null;

    // 서버 확인(로그인 확인 → 내 문서 → 조회)을 기다리는 동안 지난번 화면을 먼저 보여 준다
    // (docs/12-session-snapshot.md). 로그인 상태가 먼저 정해졌으면 아무것도 하지 않는다.
    let settled = false;
    let restoredUid: string | null = null;
    if (isRestorablePath(window.location.pathname)) {
      void loadSnapshot().then((snapshot) => {
        if (settled || !snapshot) return;
        const { user, queries } = snapshot;
        if (latestUid !== null && latestUid !== user.uid) return;
        // 언어가 다르면(쿠키 삭제) 곧 그 언어의 화면으로 다시 그려진다 — 두 번 바뀌지 않게 기다린다
        if (user.locale && user.locale !== getActiveLocale()) return;
        restoredUid = user.uid;
        restoreQueries(queryClient, queries);
        // 웹뷰는 앱을 끄면 세션 쿠키를 잃을 수 있다. 없으면 middleware 가 탭 화면을 랜딩으로 되돌린다
        setAuthCookie('with_couple');
        setUserRestored(true);
        setUser(user);
      });
    }

    const unsubscribe = onAuthStateChanged(async (firebaseUser) => {
      latestUid = firebaseUser?.uid ?? null;
      if (!firebaseUser) {
        settled = true;
        setAuthCookie(null);
        setUserRestored(false);
        setUser(null);
        setLoadFailed(false);
        return;
      }

      // 되살린 화면이 지금 로그인한 계정의 것이 아니면 바로 치운다
      if (restoredUid !== null && restoredUid !== firebaseUser.uid) {
        restoredUid = null;
        setUserRestored(false);
        setUser(undefined);
      }

      let userDoc: User | null;
      try {
        userDoc = await getOwnUserDocumentWithRetry(firebaseUser.uid);
        if (!userDoc) {
          // 문서가 "확실히 없을 때"만 만든다. 그 사이 생긴 문서가 있으면 덮어쓰지 않고 그대로 쓴다.
          const { user, created } = await createUserDocumentIfAbsent(firebaseUser.uid, {
            email: firebaseUser.email ?? '',
            displayName: firebaseUser.displayName ?? '',
            photoURL: firebaseUser.photoURL ?? null,
            coupleId: null,
          });
          if (created) {
            trackEvent('sign_up', {
              method: signUpMethod(firebaseUser.providerData[0]?.providerId),
            });
          }
          userDoc = user;
        }
      } catch (e) {
        if (latestUid !== firebaseUser.uid) return;
        console.error('[AuthInit] 사용자 문서 로드 실패:', e);
        settled = true;
        setLoadFailed(true);
        return;
      }
      if (latestUid !== firebaseUser.uid) return;

      settled = true;
      setLoadFailed(false);
      setAuthCookie(userDoc.coupleId !== null ? 'with_couple' : 'no_couple');
      setUserRestored(false);
      setUser(userDoc);

      if (userDoc.locale) {
        // 언어는 문서 값이 우선이다. 쿠키를 맞추고, 지금 보이는 화면의 언어가 다르면(새 기기·쿠키 삭제)
        // 그 언어로 만든 화면을 다시 받아 메시지·<html lang> 을 갱신한다.
        // 쿠키가 아니라 화면과 비교한다 — 화면을 받은 뒤 쿠키만 바뀌었으면 쿠키로는 어긋난 것을 알 수 없다.
        setLocaleCookie(userDoc.locale);
        if (userDoc.locale !== getActiveLocale()) router.refresh();
      } else {
        // 언어를 고른 적 없는 계정은 지금 보고 있는 언어(기기 언어 자동 감지 포함)를 남겨
        // 푸시 알림(Cloud Functions)이 같은 언어로 가게 한다. 화면은 이미 이 언어라 다시 그리지 않는다.
        void updateUserDocument(firebaseUser.uid, { locale: getActiveLocale() }).catch((e) =>
          console.warn('[AuthInit] users.locale backfill failed:', e)
        );
      }
    });

    return () => {
      settled = true;
      unsubscribe();
    };
  }, [setUser, setUserRestored, queryClient, router, resumeAccountDeletion]);

  if (isResumingDeletion) {
    return (
      <div data-testid="account-deletion-progress" className="fixed inset-0 z-[100] bg-background">
        <FullScreenSpinner />
      </div>
    );
  }

  if (!loadFailed) return null;

  return (
    <div
      data-testid="auth-load-error"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background"
    >
      <EmptyState
        icon={<WifiOff />}
        title={t('title')}
        description={t('description')}
        action={
          <Button data-testid="auth-load-error-retry" onClick={() => window.location.reload()}>
            {t('retry')}
          </Button>
        }
      />
    </div>
  );
}
