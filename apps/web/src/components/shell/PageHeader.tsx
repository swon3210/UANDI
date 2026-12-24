'use client';

import type { ComponentProps } from 'react';
import { Header, Logo } from '@uandi/ui';
import { ProfileMenu } from '@/components/shell/ProfileMenu';

type HeaderProps = ComponentProps<typeof Header>;

/**
 * AppShell 안에서 사용하는 페이지 헤더.
 * - 좌측: leftSlot을 지정하지 않으면 로고(아이콘)를 둔다 — 루트 페이지(대시보드)용.
 *   드릴다운 페이지는 뒤로가기(←) 등 자체 leftSlot을 넘긴다.
 * - 우측: 전역 프로필 메뉴(공지사항·의견 보내기·설정·로그아웃)를 자동으로 붙여 모든 페이지에서 접근하게 한다.
 *   페이지별 액션은 rightSlot으로 넘기면 프로필 왼쪽에 배치된다.
 */
export function PageHeader({ leftSlot, rightSlot, ...rest }: HeaderProps) {
  return (
    <Header
      {...rest}
      leftSlot={
        leftSlot ?? <Logo variant="icon" className="h-7 w-auto" data-testid="header-logo" />
      }
      rightSlot={
        <div className="flex items-center gap-1">
          {rightSlot}
          <ProfileMenu />
        </div>
      }
    />
  );
}
