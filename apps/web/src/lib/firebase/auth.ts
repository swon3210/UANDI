import {
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  revokeAccessToken,
  signOut as firebaseSignOut,
  onAuthStateChanged as firebaseOnAuthStateChanged,
} from 'firebase/auth';
import type {
  AuthProvider,
  User as FirebaseUser,
  Unsubscribe,
  UserCredential,
} from 'firebase/auth';
import { getAuth } from './config';
import { removeCurrentDeviceTokens } from '@/services/fcm-token';
import { clearSnapshot } from '@/lib/session-snapshot';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Apple 로그인 — App Store 심사 가이드라인 4.8 대응(제3자 소셜 로그인 제공 시 필수).
// Firebase Console에서 Apple provider 활성화 + Apple Developer의 Service ID/Key 설정이 선행돼야 한다.
const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');

export function isInAppWebView(): boolean {
  if (typeof window === 'undefined') return false;
  // 네이티브 RN WebView 래퍼가 주입하는 신호로 감지한다.
  // iOS 는 구글 disallowed_useragent 차단을 피하려고 UA 에서 'wv' 를 뺀 깨끗한 Safari UA 를 쓰므로,
  // UA 문자열만으로는 WebView 를 감지할 수 없다. 브리지 존재로 판단해야 iOS 도 계속 redirect 경로를 탄다
  // (WKWebView 는 signInWithPopup 이 동작하지 않음).
  if (window.__UANDI_NATIVE__ != null || window.ReactNativeWebView != null) return true;
  const ua = navigator.userAgent;
  return /wv|WebView/i.test(ua) || (/Android/.test(ua) && /Version\/[\d.]+/.test(ua));
}

// 공통 로그인 헬퍼: 인앱 WebView는 signInWithRedirect(팝업이 외부 브라우저로 열리는 문제 방지),
// 그 외에는 signInWithPopup을 사용한다.
async function signInWithProvider(provider: AuthProvider): Promise<void> {
  if (isInAppWebView()) {
    await signInWithRedirect(getAuth(), provider);
    return;
  }
  await signInWithPopup(getAuth(), provider);
}

export async function signInWithGoogle(): Promise<void> {
  // E2E 테스트에서 에러 시나리오 모킹용 (config.ts에서 window.__signInWithGoogle 설정)
  const w = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : null;
  if (w?.__signInWithGoogleMock) {
    await (w.__signInWithGoogleMock as () => Promise<void>)();
    return;
  }

  await signInWithProvider(googleProvider);
}

export async function signInWithApple(): Promise<void> {
  // E2E 테스트에서 에러 시나리오 모킹용
  const w = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : null;
  if (w?.__signInWithAppleMock) {
    await (w.__signInWithAppleMock as () => Promise<void>)();
    return;
  }

  await signInWithProvider(appleProvider);
}

export async function signOut(): Promise<void> {
  // 로그아웃 전에 현재 기기의 FCM 토큰을 제거해, 로그아웃 후에도 푸시가 오는 것을 막는다.
  // best-effort — 실패해도 로그아웃은 진행한다.
  const uid = getAuth().currentUser?.uid ?? null;
  if (uid) {
    await removeCurrentDeviceTokens(uid).catch(() => {});
  }
  // 이 기기에 남긴 지난 화면도 지운다 — 로그아웃한 뒤에 앱을 열었을 때 잠깐이라도 보이지 않게
  await clearSnapshot();
  await firebaseSignOut(getAuth());
}

/** 현재 로그인에 쓴 소셜 계정 종류. Google/Apple이 아니면(테스트용 이메일 로그인 등) null. */
export function getSignInProvider(): 'google' | 'apple' | null {
  const providerId = getAuth().currentUser?.providerData[0]?.providerId;
  if (providerId === 'google.com') return 'google';
  if (providerId === 'apple.com') return 'apple';
  return null;
}

// ── Apple 계정 연결 끊기 (docs/04-auth-flow.md 「Apple 계정 연결 끊기」) ──────────────
// Apple 토큰 폐기에는 "방금 한 Apple 로그인"의 access token 이 필요하다(Firebase 는 토큰을 저장하지 않는다).
// 그래서 탈퇴 직전에 Apple 재인증을 거친다. 인앱 WebView 는 팝업이 열리지 않아 리다이렉트를 쓴다.

/** 재인증 결과에서 Apple access token 을 꺼낸다. Apple 결과가 아니거나 토큰이 없으면 null */
export function appleAccessTokenFromResult(result: UserCredential): string | null {
  return OAuthProvider.credentialFromResult(result)?.accessToken ?? null;
}

/**
 * E2E 전용 대체 지점. Apple 로그인 화면(팝업·리다이렉트)은 Google 이 호스팅하는 스크립트가 있어야 뜨므로,
 * E2E 는 화면만 에뮬레이터 재인증으로 대신하고 결과 처리·토큰 폐기·서버 탈퇴는 실제 코드로 검증한다.
 */
type AppleReauthE2EMocks = {
  __appleReauthPopupMock?: () => Promise<UserCredential>;
  __appleReauthRedirectMock?: () => Promise<void>;
  __redirectSignInResultMock?: () => Promise<UserCredential | null>;
};

function appleReauthE2EMocks(): AppleReauthE2EMocks {
  return typeof window !== 'undefined' ? (window as unknown as AppleReauthE2EMocks) : {};
}

/** 팝업으로 Apple 재인증을 하고 access token 을 돌려준다(브라우저 — 로컬 개발·E2E) */
export async function reauthenticateWithApplePopup(): Promise<string | null> {
  const user = getAuth().currentUser;
  if (!user) throw new Error('NOT_AUTHENTICATED');
  const mock = appleReauthE2EMocks().__appleReauthPopupMock;
  const result = mock ? await mock() : await reauthenticateWithPopup(user, appleProvider);
  return appleAccessTokenFromResult(result);
}

/**
 * 리다이렉트로 Apple 재인증을 시작한다(인앱 WebView). 페이지를 떠나므로 결과는
 * 복귀 후 getRedirectSignInResult() 로 받는다.
 */
export async function reauthenticateWithAppleRedirect(): Promise<void> {
  const user = getAuth().currentUser;
  if (!user) throw new Error('NOT_AUTHENTICATED');
  const mock = appleReauthE2EMocks().__appleReauthRedirectMock;
  if (mock) {
    await mock();
    return;
  }
  await reauthenticateWithRedirect(user, appleProvider);
}

/** Apple access token 을 폐기해 이용자의 Apple 계정과 앱의 연결을 끊는다 */
export async function revokeAppleAccessToken(accessToken: string): Promise<void> {
  await revokeAccessToken(getAuth(), accessToken);
}

export function onAuthStateChanged(callback: (user: FirebaseUser | null) => void): Unsubscribe {
  return firebaseOnAuthStateChanged(getAuth(), callback);
}

// 인앱 WebView 는 signInWithRedirect 를 사용하므로, 리다이렉트 복귀 시 결과를 완료 처리해야 한다.
// 이 호출이 없으면 실패(예: iOS 저장소 차단으로 인한 애플 로그인 실패)가 조용히 삼켜진다.
// 성공 시에는 onAuthStateChanged 가 발화하므로 로그인에는 반환값이 필요 없지만, 에러 표면화와
// 탈퇴 전 Apple 재인증 결과 처리(「Apple 계정 연결 끊기」)에 쓴다.
//
// 리다이렉트 결과는 "이번 페이지 로드"에 하나뿐인 사실이다. SDK 는 첫 호출에만 결과를 주고 다음 호출에는
// null 을 주므로, 여러 번 불려도(React StrictMode 의 effect 재실행 등) 같은 결과를 받도록 한 번만 조회한다.
let redirectSignInResult: Promise<UserCredential | null> | null = null;

export function getRedirectSignInResult(): Promise<UserCredential | null> {
  if (!redirectSignInResult) {
    const auth = getAuth();
    const mock = appleReauthE2EMocks().__redirectSignInResultMock;
    redirectSignInResult = mock ? mock() : getRedirectResult(auth);
  }
  return redirectSignInResult;
}
