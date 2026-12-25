'use client';

import type { ComponentProps } from 'react';
import { Header } from '@uandi/ui';
import { ProfileMenu } from '@/components/shell/ProfileMenu';

type HeaderProps = ComponentProps<typeof Header>;

/**
 * AppShell 안에서 사용하는 페이지 헤더.
 * - 좌측: 하단 탭 화면(대시보드·내역·현금흐름)은 비워 둔다.
 *   드릴다운 페이지는 뒤로가기(←) 등 자체 leftSlot을 넘긴다.
 * - 우측: 전역 프로필 메뉴(공지사항·의견 보내기·설정·로그아웃)를 자동으로 붙여 모든 페이지에서 접근하게 한다.
 *   페이지별 액션은 rightSlot으로 넘기면 프로필 왼쪽에 배치된다.
 */
export function PageHeader({ rightSlot, ...rest }: HeaderProps) {
  return (
    <Header
      {...rest}
      rightSlot={
        <div className="flex items-center gap-1">
          {rightSlot}
          <ProfileMenu />
        </div>
      }
    />
  );
}
