'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useAtomValue } from 'jotai';
import { FlaskConical, ShieldOff, WifiOff } from 'lucide-react';
import { Button, EmptyState } from '@uandi/ui';
import { MascotLoader } from '@/components/MascotLoader';
import { signInWithApple, signInWithGoogle } from '@/lib/firebase/auth';
import { authStatusAtom } from '@/stores/auth.store';
import { previewAccessStatusAtom } from '@/stores/preview-access.store';

/** Firebase auth 에러 코드 → landing.errors 메시지 키 (랜딩과 같다) */
const ERROR_KEYS = {
  'auth/popup-blocked': 'popupBlocked',
  'auth/network-request-failed': 'network',
} as const;

type PreviewAccessClientProps = {
  /** 확인을 통과한 뒤 갈 경로(같은 출처의 절대 경로로 정리된 값) */
  nextPath: string;
  /** 방금 로그인한 계정이 거절돼 돌아왔는가 */
  denied: boolean;
};

export function PreviewAccessClient({ nextPath, denied }: PreviewAccessClientProps) {
  const t = useTranslations('landing');
  const authStatus = useAtomValue(authStatusAtom);
  const accessStatus = useAtomValue(previewAccessStatusAtom);
  const [loginError, setLoginError] = useState<string | null>(null);

  const signedIn =
    authStatus === 'authenticated_with_couple' || authStatus === 'authenticated_no_couple';
  // 계정 확인(PreviewAccessGuard)과 사용자 문서 로드(AuthInit)가 모두 끝난 뒤에 이동한다.
  // 인증 쿠키가 생기기 전에 가면 middleware 가 홈으로 돌려보내 가려던 경로를 잃는다.
  const ready = signedIn && accessStatus === 'allowed';

  useEffect(() => {
    // 게이트 통과 쿠키는 서버가 방금 심었다. middleware 가 새 쿠키를 보도록 전체 이동한다.
    if (ready) window.location.replace(nextPath);
  }, [ready, nextPath]);

  const handleLogin = async (signIn: () => Promise<void>) => {
    setLoginError(null);
    try {
      await signIn();
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      if (code === 'auth/popup-closed-by-user') return;
      const key = ERROR_KEYS[code as keyof typeof ERROR_KEYS] ?? 'unknown';
      setLoginError(t(`errors.${key}`));
    }
  };

  if (accessStatus === 'error') {
    return (
      <main
        data-testid="preview-access-page"
        className="flex min-h-screen items-center justify-center"
      >
        <div data-testid="preview-access-error">
          <EmptyState
            icon={<WifiOff />}
            title={t('previewAccess.errorTitle')}
            description={t('previewAccess.errorDescription')}
            action={
              <Button onClick={() => window.location.reload()}>{t('previewAccess.retry')}</Button>
            }
          />
        </div>
      </main>
    );
  }

  if (authStatus === 'loading' || signedIn || accessStatus !== 'idle') {
    return <MascotLoader fullScreen />;
  }

  return (
    <main
      data-testid="preview-access-page"
      className="flex min-h-screen items-center justify-center"
    >
      <div data-testid={denied ? 'preview-access-denied' : 'preview-access-sign-in'}>
        <EmptyState
          icon={denied ? <ShieldOff /> : <FlaskConical />}
          title={t(denied ? 'previewAccess.deniedTitle' : 'previewAccess.title')}
          description={t(denied ? 'previewAccess.deniedDescription' : 'previewAccess.description')}
          action={
            <div className="flex w-64 flex-col gap-3">
              <Button
                data-testid="preview-access-google"
                onClick={() => void handleLogin(signInWithGoogle)}
              >
                {t('previewAccess.google')}
              </Button>
              <Button
                data-testid="preview-access-apple"
                className="bg-black text-white hover:bg-black/90"
                onClick={() => void handleLogin(signInWithApple)}
              >
                {t('previewAccess.apple')}
              </Button>
              {loginError && (
                <p role="alert" className="text-sm text-destructive">
                  {loginError}
                </p>
              )}
            </div>
          }
        />
      </div>
    </main>
  );
}
