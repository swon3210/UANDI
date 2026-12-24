'use client';

import type { MouseEvent } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { LayoutDashboard, ReceiptText, TrendingUp } from 'lucide-react';
import { BottomNav, type BottomNavItem, type SidebarLinkProps } from '@uandi/ui';
import { CASHBOOK_ROUTES } from '@/lib/cashbook-routes';

export type CashbookTab = 'dashboard' | 'history' | 'cashflow';

type CashbookTabBarProps = {
  activeTab: CashbookTab;
  /** 기록을 쌓는 방식(push·replace·back)은 화면이 정한다 */
  onTabClick?: (tab: CashbookTab, event: MouseEvent<HTMLAnchorElement>) => void;
};

const TABS: { id: CashbookTab; Icon: BottomNavItem['Icon'] }[] = [
  { id: 'dashboard', Icon: LayoutDashboard },
  { id: 'history', Icon: ReceiptText },
  { id: 'cashflow', Icon: TrendingUp },
];

const TabLink = (props: SidebarLinkProps) => <Link {...props} />;

/**
 * 가계부 하단 탭 — 대시보드 · 내역 · 현금흐름.
 * 명세: docs/pages/inner/cashbook-bottom-nav.md
 */
export function CashbookTabBar({ activeTab, onTabClick }: CashbookTabBarProps) {
  const t = useTranslations('shell.tabs');
  return (
    <BottomNav
      label={t('label')}
      data-testid="cashbook-tab-bar"
      activeId={activeTab}
      LinkComponent={TabLink}
      items={TABS.map(({ id, Icon }) => ({
        id,
        Icon,
        label: t(id),
        href: CASHBOOK_ROUTES[id],
        'data-testid': `cashbook-tab-${id}`,
      }))}
      onItemClick={(item, event) => onTabClick?.(item.id as CashbookTab, event)}
    />
  );
}
