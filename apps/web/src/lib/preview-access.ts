/**
 * 프리뷰 테스터 입장 — 프리뷰 배포에서 등록한 계정만 브라우저로 들어오게 한다.
 * 명세: docs/pages/08-get-app.md 「프리뷰 테스터 입장」
 *
 * middleware(edge)·API·서버 컴포넌트가 함께 쓰므로 Node 전용 모듈을 가져오지 않는다.
 * 앱 전용 게이트와 마찬가지로 접근 제어가 아니다 — 쿠키는 "이 브라우저가 확인을 거쳤다"는 표식일 뿐이다.
 */
export const PREVIEW_ACCESS_PATH = '/preview-access';
export const PREVIEW_ACCESS_COOKIE = 'uandi-preview';
/** 쿠키 수명(초) — 30일. 로그인 상태로 페이지를 열 때마다 다시 확인하며 갱신된다. */
export const PREVIEW_ACCESS_MAX_AGE = 60 * 60 * 24 * 30;

/** PREVIEW_ALLOWED_EMAILS(쉼표 구분)를 소문자 목록으로. 공개 저장소라 이메일은 환경변수에 둔다. */
export function getPreviewAllowedEmails(): string[] {
  return (process.env.PREVIEW_ALLOWED_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * 등록된 이메일이 있고 프로덕션 배포가 아닐 때만 켜진다.
 * 프로덕션 배포(VERCEL_ENV=production)에서는 값이 있어도 꺼진다 — 실수로 넣어도 브라우저 로그인이 열리지 않게.
 */
export function isPreviewAccessEnabled(): boolean {
  if (process.env.VERCEL_ENV === 'production') return false;
  return getPreviewAllowedEmails().length > 0;
}

export function isPreviewAllowedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return getPreviewAllowedEmails().includes(email.trim().toLowerCase());
}

/** 게이트가 브라우저 요청을 통과시켜도 되는가: 입장 페이지 자신이거나, 확인을 거친 브라우저(쿠키). */
export function isPreviewAccessRequest(input: {
  pathname: string;
  previewCookie: string | undefined;
}): boolean {
  if (!isPreviewAccessEnabled()) return false;
  return input.pathname === PREVIEW_ACCESS_PATH || input.previewCookie === '1';
}

/** 입장 페이지 주소. 가려던 경로가 있으면 next 로 이어 준다. */
export function previewAccessHref(nextPath: string): string {
  return nextPath === '/'
    ? PREVIEW_ACCESS_PATH
    : `${PREVIEW_ACCESS_PATH}?next=${encodeURIComponent(nextPath)}`;
}
