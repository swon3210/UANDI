'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ANNOUNCEMENTS } from '@/content/announcements';
import { openAnalyticsConsentSheet } from '@/components/analytics/openAnalyticsConsentSheet';
import { getUnreadAnnouncements } from '@/lib/announcements';
import { useAnalyticsConsent } from './useAnalyticsConsent';
import { useAuth } from './useAuth';
import { isTourSeen, TOUR_OPEN_DELAY_MS } from './useCashbookEntryAutoOpen';

/**
 * 이용 기록 보내기에 답한 적 없는 사용자에게 대시보드에서 한 번 묻는다(docs/09-analytics.md 「동의」).
 * 온보딩 투어나 안 읽은 공지가 뜨는 방문이면 다음 방문으로 미룬다. 판단은 화면당 한 번,
 * 투어·공지가 "봤음"을 기록하기 전에 내려 둔다.
 * users 문서·localStorage(외부 시스템) 상태에 반응하는 일회성 동작이라 effect + ref 가드를 쓴다.
 */
export function useAnalyticsConsentPrompt() {
  const router = useRouter();
  const { user } = useAuth();
  const { setGranted } = useAnalyticsConsent();
  const handledRef = useRef(false);
  const decisionRef = useRef<'open' | 'skip' | null>(null);
  const setGrantedRef = useRef(setGranted);
  useEffect(() => {
    setGrantedRef.current = setGranted;
  }, [setGranted]);

  const ready = !!user?.coupleId;
  const unanswered = ready && !user?.analyticsConsent;
  const hasUnread = ready && getUnreadAnnouncements(ANNOUNCEMENTS, user).length > 0;

  useEffect(() => {
    if (!ready) return;
    if (decisionRef.current === null) {
      decisionRef.current = unanswered && !hasUnread && isTourSeen() ? 'open' : 'skip';
    }
    if (decisionRef.current === 'skip' || !unanswered || handledRef.current) return;

    const timer = setTimeout(() => {
      if (handledRef.current) return;
      handledRef.current = true; // StrictMode 더블마운트 / 리렌더 가드
      openAnalyticsConsentSheet({
        onAnswer: (granted) => setGrantedRef.current(granted),
        onViewPolicy: () => router.push('/privacy'),
      });
    }, TOUR_OPEN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [ready, unanswered, hasUnread, router]);
}
