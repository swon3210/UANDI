'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useAtomValue } from 'jotai';
import { userAtom } from '@/stores/auth.store';
import { identifyUser, setAnalyticsConsent, trackPageView } from '@/lib/analytics';

/**
 * 이용 기록 보내기 동의를 GA4 에 반영하고, 동의한 사용자의 경로 변경을 page_view 로,
 * 로그인 사용자를 user_id 로 동기화한다(docs/09-analytics.md).
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const user = useAtomValue(userAtom);
  const authLoading = user === undefined;
  const uid = user?.uid ?? null;
  const hasCouple = user?.coupleId != null;
  const consented = user?.analyticsConsent?.granted === true;

  // 아래 두 effect 보다 먼저 실행돼야 한다(선언 순서대로 실행).
  // 로그인 확인 전에는 건너뛴다 — 동의한 사용자의 분석용 쿠키를 앱을 열 때마다 지우지 않게.
  useEffect(() => {
    if (!authLoading) setAnalyticsConsent(consented);
  }, [authLoading, consented]);

  useEffect(() => {
    if (consented && uid) identifyUser({ uid, hasCouple });
  }, [consented, uid, hasCouple]);

  useEffect(() => {
    if (consented && pathname) trackPageView(pathname);
  }, [consented, pathname]);

  return null;
}
