'use client';

import { useState, type MouseEvent } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAtomValue } from 'jotai';
import { CASHBOOK_ROUTES } from '@/lib/cashbook-routes';
import { getDashboardQuery, requestHistoryRestore } from '@/lib/cashbook-tab-memory';
import { getPreviousPath, markNextAsReplace } from '@/lib/nav-history';
import { userAtom } from '@/stores/auth.store';
import { CashbookTabBar, type CashbookTab } from './CashbookTabBar';

const TABS: CashbookTab[] = ['dashboard', 'history', 'cashflow'];

/**
 * 하단 탭을 경로에 연결한다. 대시보드·내역·현금흐름에서만 보인다.
 * 기록은 `대시보드` 또는 `대시보드 → 다른 탭 하나`로 유지한다(뒤로가기 한 번에 대시보드).
 * 명세: docs/pages/inner/cashbook-bottom-nav.md
 */
export function CashbookTabs() {
  const router = useRouter();
  const pathname = usePathname();
  const uid = useAtomValue(userAtom)?.uid ?? '';
  const activeTab = TABS.find((tab) => CASHBOOK_ROUTES[tab] === pathname);

  // 누르는 즉시 강조를 옮긴다. 화면이 바뀌면(뒤로가기 포함) 실제 경로를 따른다.
  const [pending, setPending] = useState<{ tab: CashbookTab; from: string } | null>(null);
  if (pending && pending.from !== pathname) setPending(null);

  if (!activeTab) return null;
  const shownTab = pending?.from === pathname ? pending.tab : activeTab;

  const handleTabClick = (tab: CashbookTab, event: MouseEvent<HTMLAnchorElement>) => {
    // 새 탭으로 열기 등은 브라우저에 맡긴다
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();

    if (tab === activeTab) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // 이미 그 탭으로 가는 중이면 기록이 두 번 쌓이지 않게 무시한다
    if (tab === shownTab) return;
    setPending({ tab, from: pathname });

    if (tab === 'history') requestHistoryRestore();

    if (activeTab === 'dashboard') {
      router.push(CASHBOOK_ROUTES[tab]);
      return;
    }
    if (tab === 'dashboard') {
      if (getPreviousPath() === CASHBOOK_ROUTES.dashboard) {
        router.back();
        return;
      }
      const query = getDashboardQuery(uid);
      markNextAsReplace();
      router.replace(query ? `${CASHBOOK_ROUTES.dashboard}?${query}` : CASHBOOK_ROUTES.dashboard);
      return;
    }
    markNextAsReplace();
    router.replace(CASHBOOK_ROUTES[tab]);
  };

  return <CashbookTabBar activeTab={shownTab} onTabClick={handleTabClick} />;
}
