'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAtomValue } from 'jotai';
import { type Space } from '@uandi/ui';
import { authStatusAtom } from '@/stores/auth.store';
import { MascotLoader } from '@/components/MascotLoader';

type AppShellProps = {
  space: Space;
  children: React.ReactNode;
};

export function AppShell({ space, children }: AppShellProps) {
  const authStatus = useAtomValue(authStatusAtom);
  const router = useRouter();

  useEffect(() => {
    if (authStatus === 'unauthenticated') {
      router.replace('/');
    } else if (authStatus === 'authenticated_no_couple') {
      router.replace('/onboarding');
    }
  }, [authStatus, router]);

  if (
    authStatus === 'loading' ||
    authStatus === 'unauthenticated' ||
    authStatus === 'authenticated_no_couple'
  ) {
    return <MascotLoader fullScreen />;
  }

  // 전역 네비게이션은 없다. 대시보드가 루트이고, 하위 페이지는 헤더의 뒤로가기로 거슬러 올라간다.
  return (
    <div data-space={space} className="min-h-screen">
      {children}
    </div>
  );
}
