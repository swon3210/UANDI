import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_HOST, isAdminHost } from '@/lib/admin/admin-host';
import {
  APP_CLIENT_COOKIE,
  GET_APP_PATH,
  isAppGateEnabled,
  isAppRequest,
  isGateExemptPath,
} from '@/lib/app-gate';
import { DISABLED_ROUTE_FALLBACK, isDisabledRoute } from '@/lib/disabled-features';
import { LOCALE_COOKIE, resolveLocale } from '@/lib/locale';
import { PREVIEW_ACCESS_COOKIE, isPreviewAccessRequest } from '@/lib/preview-access';

// AuthInit.tsx에서 로그인/로그아웃 시 설정하는 쿠키
// 값: 'with_couple' | 'no_couple' | (없음 = 미인증 또는 첫 방문)
const AUTH_COOKIE = 'uandi-auth';

// /admin 은 로그인만 요구한다(커플 불필요). 권한은 API가 ADMIN_EMAILS 로 검사한다.
const PROTECTED_ROUTES = [
  '/inner',
  '/outer',
  '/community',
  '/settings',
  '/announcements',
  '/admin',
];
const COUPLE_REQUIRED_ROUTES = ['/inner', '/outer', '/community', '/settings', '/announcements'];

/**
 * 화면은 언어별로 미리 만들어 둔다(app/[locale]). 주소에는 언어를 드러내지 않고, 요청마다
 * 쿠키 → Accept-Language → 'ko' 로 고른 언어의 화면으로 내부 rewrite 한다(docs/10-i18n.md).
 */
function showPage(request: NextRequest, pathname = request.nextUrl.pathname) {
  const locale = resolveLocale({
    cookieValue: request.cookies.get(LOCALE_COOKIE)?.value,
    acceptLanguage: request.headers.get('accept-language'),
  });
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === '/' ? '' : pathname}`;
  return NextResponse.rewrite(url);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const authCookie = request.cookies.get(AUTH_COOKIE)?.value;

  // public/ 정적 파일(확장자 있는 경로)은 인증·커플·앱 게이트 대상이 아니다.
  // next/image 최적화 서버가 쿠키 없이 원본(/announcements/*.png 등)을 가져오므로,
  // 여기서 통과시키지 않으면 보호 경로 접두어에 걸려 /로 리다이렉트되어 이미지가 깨진다.
  // /__/* 는 next.config.ts 가 Firebase Auth 핸들러로 넘기는 프록시라 화면이 아니다.
  if (pathname.startsWith('/__/') || /\.[a-z0-9]+$/i.test(pathname)) {
    return NextResponse.next();
  }

  // 어드민 전용 도메인: / 를 어드민 화면으로 보여주고 다른 앱 화면은 열지 않는다.
  // 로그인은 어드민 화면이 직접 받으므로 쿠키 검사를 하지 않는다.
  if (ADMIN_HOST) {
    if (isAdminHost(request.headers.get('host'))) {
      if (pathname === '/') return showPage(request, '/admin');
      return NextResponse.redirect(new URL('/', request.url));
    }
    // 서비스 도메인에는 어드민이 없는 것처럼 404(존재하지 않는 경로로 rewrite → not-found)
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      return showPage(request, '/_not-found-admin');
    }
  }

  // 앱 전용 게이트: 일반 브라우저는 앱 설치 안내로 보낸다(docs/pages/08-get-app.md).
  // 어드민 도메인은 위에서 이미 반환됐으므로 영향받지 않는다.
  if (isAppGateEnabled() && !isGateExemptPath(pathname)) {
    const isApp = isAppRequest({
      pathname,
      userAgent: request.headers.get('user-agent'),
      appCookie: request.cookies.get(APP_CLIENT_COOKIE)?.value,
    });
    // 프리뷰 배포: 등록한 테스터가 확인을 거친 브라우저(쿠키)와 입장 페이지는 통과시킨다.
    const isPreviewTester = isPreviewAccessRequest({
      pathname,
      previewCookie: request.cookies.get(PREVIEW_ACCESS_COOKIE)?.value,
    });
    if (!isApp && !isPreviewTester) {
      const url = new URL(GET_APP_PATH, request.url);
      const next = `${pathname}${request.nextUrl.search}`;
      if (next !== '/') url.searchParams.set('next', next);
      return NextResponse.redirect(url);
    }
  }

  // 관리하지 않는 기능(재테크·커뮤니티)은 가계부로 보낸다.
  // 미인증이면 가계부(보호 경로)에서 다시 홈으로 리다이렉트된다.
  if (isDisabledRoute(pathname)) {
    return NextResponse.redirect(new URL(DISABLED_ROUTE_FALLBACK, request.url));
  }

  // 쿠키 없음 = 미인증 또는 첫 방문
  // 보호된 경로(/inner, /outer, /settings, /onboarding)는 홈으로 리다이렉트
  if (!authCookie) {
    if (PROTECTED_ROUTES.some((r) => pathname.startsWith(r))) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    if (pathname === '/onboarding') {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return showPage(request);
  }

  // 커플 미연결 상태
  if (authCookie === 'no_couple') {
    if (pathname === '/') {
      return NextResponse.redirect(new URL('/onboarding', request.url));
    }
    if (COUPLE_REQUIRED_ROUTES.some((r) => pathname.startsWith(r))) {
      return NextResponse.redirect(new URL('/onboarding', request.url));
    }
    return showPage(request);
  }

  // 커플 연결 완료 상태
  if (authCookie === 'with_couple') {
    if (pathname === '/onboarding') {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return showPage(request);
  }

  return showPage(request);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/|\\.well-known).*)'],
};
