/**
 * 당장 관리하지 않아 접근을 막아 둔 기능의 라우트 목록.
 *
 * 가계부(/inner/cashbook)만 열어 두고, 재테크(/outer)·커뮤니티(/community)는 막는다.
 * 갤러리(/inner/photos)는 2026-12에 제거했다. 라우트가 없지만 옛 링크·북마크가 404 대신
 * 가계부로 가도록 목록에 남겨 둔다.
 * - middleware.ts: 해당 경로로 들어오면 가계부로 리다이렉트
 *
 * 기능을 다시 열려면 이 배열에서 경로를 빼고(해당 E2E의 test.skip도 함께 해제), 그 공간으로 가는
 * 진입점도 다시 만들어야 한다 — 사이드바 진입 버튼(☰)은 2026-12에 없앴다(docs/08-spaces.md §4).
 */
export const DISABLED_ROUTE_PREFIXES = ['/outer', '/community', '/inner/photos'] as const;

/** 막힌 기능으로 들어왔을 때 보낼 곳 */
export const DISABLED_ROUTE_FALLBACK = '/inner/cashbook';

export function isDisabledRoute(pathname: string): boolean {
  return DISABLED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}
