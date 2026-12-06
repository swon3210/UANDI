/**
 * 자체 도메인. 이 호스트로 접속하면 로그인 핸드오프(/__/auth/*)도 같은 도메인에서 한다.
 * next.config.ts 의 /__/auth 프록시가 모든 도메인에 걸려 있어 그대로 동작한다.
 * 여기에 넣는 도메인은 Firebase 승인 도메인, Google OAuth 리디렉션 URI
 * (https://{host}/__/auth/handler), Apple Service ID Return URL 에도 등록돼 있어야 한다.
 */
const FIRST_PARTY_AUTH_HOSTS = ['mallang.dev'];

type ResolveAuthDomainInput = {
  /** 접속한 호스트(window.location.hostname). 서버에서는 undefined */
  host: string | undefined;
  /** NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN */
  configured: string | undefined;
  /** NEXT_PUBLIC_FIREBASE_PROJECT_ID */
  projectId: string | undefined;
};

/**
 * Firebase authDomain 을 접속한 호스트에 맞춰 고른다.
 *
 * - 자체 도메인(mallang.dev): 그 도메인 그대로. 구글 로그인 창에 firebaseapp.com 이나
 *   vercel.app 대신 서비스 도메인이 보이고, 로그인 창이 다른 도메인으로 넘어가지 않는다.
 * - 프로덕션 authDomain(uandi-web.vercel.app)은 안드로이드 앱의 App Links(autoVerify) 도메인이기도 하다.
 *   다른 출처(Vercel Preview 등)에서 로그인 팝업이 이 도메인의 /__/auth/handler 를 열면
 *   크롬이 링크를 앱으로 넘겨 앱이 실행돼 버린다. 그래서 프로덕션이 아닌 *.vercel.app 에서는
 *   App Links와 무관한 기본 도메인({projectId}.firebaseapp.com)으로 인증 핸드오프를 한다.
 * - localhost·인앱 WebView 등 그 외 환경은 설정값 그대로.
 */
export function resolveAuthDomain({
  host,
  configured,
  projectId,
}: ResolveAuthDomainInput): string | undefined {
  if (!host || !configured || !projectId) return configured;
  if (FIRST_PARTY_AUTH_HOSTS.includes(host)) return host;
  if (host !== configured && host.endsWith('.vercel.app')) {
    return `${projectId}.firebaseapp.com`;
  }
  return configured;
}
