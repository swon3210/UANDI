'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { markNextAsPop, recordPath } from '@/lib/nav-history';

/** 앱 내 경로 이동을 nav-history 모듈에 기록한다(BackButton·하단 탭의 back/replace 판단용). */
export function NavigationTracker() {
  const pathname = usePathname();

  useEffect(() => {
    const onPopState = () => markNextAsPop(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (pathname) recordPath(pathname);
  }, [pathname]);

  return null;
}
