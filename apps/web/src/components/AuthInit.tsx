'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useSetAtom } from 'jotai';
import { WifiOff } from 'lucide-react';
import { Button, EmptyState } from '@uandi/ui';
import { onAuthStateChanged, getRedirectSignInResult } from '@/lib/firebase/auth';
import { setAuthCookie } from '@/lib/auth-cookie';
import { getActiveLocale, getLocaleCookie, setLocaleCookie } from '@/lib/locale';
import { signUpMethod, trackEvent } from '@/lib/analytics';
import { userAtom } from '@/stores/auth.store';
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
  const router = useRouter();
  const t = useTranslations('common.loadFailed');
  // 내 users 문서를 끝내 못 읽었을 때 — 신규 가입으로 착각해 문서를 만들지 않고 재시도 화면을 띄운다
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    // 인앱 WebView(signInWithRedirect) 복귀 시 리다이렉트 로그인 결과를 완료 처리한다.
    // 실패를 조용히 삼키지 않도록 에러를 로깅한다(예: iOS 애플 로그인 실패 원인 추적).
    getRedirectSignInResult().catch((e) => {
      console.error('[AuthInit] getRedirectResult ERROR:', e);
    });

    // 가장 최근 콜백의 uid. 사용자 문서를 읽는 사이 로그아웃(또는 계정 전환)되면 늦게 끝난 이전
    // 콜백이 상태를 덮어쓰지 않게 한다. (예: /get-app 의 브라우저 세션 정리가 로드 도중 로그아웃하면
    // 권한 없는 읽기가 실패해, 이미 로그아웃된 화면에 "계정 정보를 불러오지 못했어요"가 남았다.)
    let latestUid: string | null = null;

    const unsubscribe = onAuthStateChanged(async (firebaseUser) => {
      latestUid = firebaseUser?.uid ?? null;
      if (!firebaseUser) {
        setAuthCookie(null);
        setUser(null);
        setLoadFailed(false);
        return;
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
        setLoadFailed(true);
        return;
      }
      if (latestUid !== firebaseUser.uid) return;

      setLoadFailed(false);
      setAuthCookie(userDoc.coupleId !== null ? 'with_couple' : 'no_couple');
      setUser(userDoc);

      // 설정에서 고른 언어(users.locale)가 이 기기의 쿠키와 다르면(새 기기·쿠키 삭제) 쿠키를 맞추고
      // 서버 컴포넌트를 다시 렌더해 메시지·<html lang> 을 갱신한다. 쿠키 값이 우선이 아니라 문서 값이 우선.
      if (userDoc.locale && userDoc.locale !== getLocaleCookie()) {
        setLocaleCookie(userDoc.locale);
        router.refresh();
      } else if (!userDoc.locale) {
        // 언어를 고른 적 없는 계정은 지금 보고 있는 언어(기기 언어 자동 감지 포함)를 남겨
        // 푸시 알림(Cloud Functions)이 같은 언어로 가게 한다. 화면은 이미 이 언어라 다시 그리지 않는다.
        void updateUserDocument(firebaseUser.uid, { locale: getActiveLocale() }).catch((e) =>
          console.warn('[AuthInit] users.locale backfill failed:', e)
        );
      }
    });

    return () => unsubscribe();
  }, [setUser, router]);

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
