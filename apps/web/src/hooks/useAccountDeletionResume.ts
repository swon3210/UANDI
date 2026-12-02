import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { UserCredential } from 'firebase/auth';
import { useSetAtom } from 'jotai';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { resumeAccountDeletionAfterRedirect } from '@/services/account';
import { userAtom } from '@/stores/auth.store';

/**
 * Apple 재인증(리다이렉트)에서 돌아왔을 때 탈퇴를 이어서 처리한다 — docs/04-auth-flow.md 「Apple 계정 연결 끊기」.
 * AuthInit 이 앱 시작 시 getRedirectResult 결과(없거나 에러면 null)로 resume 을 한 번 부른다.
 * 탈퇴 대기 표식이 없으면 아무것도 하지 않으므로 평소 앱 시작에는 영향이 없다.
 */
export function useAccountDeletionResume() {
  const t = useTranslations('settings.deleteAccount');
  const setUser = useSetAtom(userAtom);
  const router = useRouter();
  /** 토큰 폐기·서버 탈퇴를 처리하는 동안 true — 화면을 스피너로 가린다 */
  const [isResuming, setIsResuming] = useState(false);

  const resume = useCallback(
    async (result: UserCredential | null) => {
      // 이 호출이 스피너를 올렸을 때만 내린다(표식이 없어 아무것도 안 한 호출이 남의 스피너를 내리지 않게)
      let started = false;
      try {
        const outcome = await resumeAccountDeletionAfterRedirect(result, () => {
          started = true;
          setIsResuming(true);
        });
        if (outcome === 'incomplete') {
          toast.error(t('appleReauthIncomplete'));
        } else if (outcome === 'deleted') {
          setUser(null);
          router.replace('/');
        }
      } catch (e) {
        console.error('[account] account deletion after reauth failed:', e);
        toast.error(t('failed'));
      } finally {
        if (started) setIsResuming(false);
      }
    },
    [t, setUser, router]
  );

  return { isResuming, resume };
}
