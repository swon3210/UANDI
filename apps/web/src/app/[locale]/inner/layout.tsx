import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/AppShell';

/**
 * 우리집 화면은 전부 빌드 때 미리 만든다 — 탭·페이지 이동에 서버 응답을 기다리지 않게.
 * 이 아래 서버 코드에서 cookies()·headers()·searchParams 를 읽으면 빌드가 실패한다(docs/10-i18n.md).
 */
export const dynamic = 'error';

export default function InnerLayout({ children }: { children: ReactNode }) {
  return <AppShell space="inner">{children}</AppShell>;
}
