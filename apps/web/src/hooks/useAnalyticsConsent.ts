'use client';

import { useCallback } from 'react';
import { Timestamp } from 'firebase/firestore';
import { useAtom } from 'jotai';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { userAtom } from '@/stores/auth.store';
import { saveAnalyticsConsent } from '@/services/user';

/**
 * 이용 기록 보내기 동의 읽기/변경(docs/09-analytics.md 「동의」).
 * 화면과 GA 전송(AnalyticsTracker)에는 바로 반영하고, 저장에 실패하면 이전 답으로 되돌린다.
 */
export function useAnalyticsConsent() {
  const t = useTranslations('settings.analytics');
  const [user, setUser] = useAtom(userAtom);
  const uid = user?.uid ?? null;
  const previous = user?.analyticsConsent;

  const setGranted = useCallback(
    (granted: boolean) => {
      if (!uid) return;
      const apply = (analyticsConsent: typeof previous) =>
        setUser((prev) => (prev && prev.uid === uid ? { ...prev, analyticsConsent } : prev));
      apply({ granted, updatedAt: Timestamp.now() });
      saveAnalyticsConsent(uid, granted).catch((e) => {
        console.error('[useAnalyticsConsent] save failed:', e);
        apply(previous);
        toast.error(t('saveError'));
      });
    },
    [uid, previous, setUser, t]
  );

  return { granted: previous?.granted === true, setGranted };
}
