import { useMutation } from '@tanstack/react-query';
import { useSetAtom } from 'jotai';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { userAtom } from '@/stores/auth.store';
import { APPLE_REAUTH_INCOMPLETE, startAccountDeletion } from '@/services/account';

export function useDeleteAccount() {
  const t = useTranslations('settings.deleteAccount');
  const setUser = useSetAtom(userAtom);
  const router = useRouter();

  return useMutation({
    mutationFn: () => startAccountDeletion(),
    onSuccess: (outcome) => {
      // 'redirecting' 은 Apple 재인증 화면으로 떠나는 중이다. 복귀 후 AuthInit 이 이어서 처리한다.
      if (outcome !== 'deleted') return;
      setUser(null);
      router.replace('/');
    },
    onError: (error) => {
      toast.error(
        error instanceof Error && error.message === APPLE_REAUTH_INCOMPLETE
          ? t('appleReauthIncomplete')
          : t('failed')
      );
    },
  });
}
