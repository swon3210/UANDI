'use client';

import type { MouseEvent } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Coins, HouseLine, Receipt, type Icon as PhosphorIcon } from '@phosphor-icons/react';
import { BottomNav, type SidebarLinkProps } from '@uandi/ui';
import { CASHBOOK_ROUTES } from '@/lib/cashbook-routes';

export type CashbookTab = 'dashboard' | 'history' | 'cashflow';

type CashbookTabBarProps = {
  activeTab: CashbookTab;
  /** 기록을 쌓는 방식(push·replace·back)은 화면이 정한다 */
  onTabClick?: (tab: CashbookTab, event: MouseEvent<HTMLAnchorElement>) => void;
};

// 카테고리 아이콘과 같은 Phosphor 세트. 평소엔 선만, 활성 탭만 채운 모양으로 그린다
const TABS: { id: CashbookTab; Icon: PhosphorIcon }[] = [
  { id: 'dashboard', Icon: HouseLine },
  { id: 'history', Icon: Receipt },
  { id: 'cashflow', Icon: Coins },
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
        renderIcon: (active) => <Icon size={24} weight={active ? 'fill' : 'regular'} />,
        label: t(id),
        href: CASHBOOK_ROUTES[id],
        'data-testid': `cashbook-tab-${id}`,
      }))}
      onItemClick={(item, event) => onTabClick?.(item.id as CashbookTab, event)}
    />
  );
}
