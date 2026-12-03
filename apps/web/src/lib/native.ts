import type { FcmTokenPlatform } from '@/types';
import { APP_CLIENT_COOKIE, APP_UA_MARKER } from './app-gate';

/**
 * 모바일 네이티브(WebView) 래퍼가 주입하는 브리지(window.__UANDI_NATIVE__)를 읽는 유틸.
 *
 * platform 은 네이티브가 페이지 로드 전에 주입한다(app-webview.tsx).
 * - android: FCM 토큰과 함께 주입
 * - ios: 토큰이 없어도 platform 만 명시 주입 (App Store 심사 대응)
 *
 * (Window.__UANDI_NATIVE__ 의 타입 선언은 NativeFcmBridge.tsx 의 `declare global` 에 있다.)
 */

/**
 * 현재 웹이 "iOS 네이티브 앱(WebView) 안"에서 렌더링되는지 여부.
 *
 * App Store 심사(Guideline 5.6) 대응으로, iOS 앱 안에서는 가계부 외 기능
 * (갤러리/재테크/커뮤니티)을 숨기기 위해 사용한다. Android/웹 브라우저에는 영향 없음.
 */
export function isIosNative(): boolean {
  if (typeof window === 'undefined') return false;
  return window.__UANDI_NATIVE__?.platform === 'ios';
}

/**
 * 현재 웹이 네이티브 앱(RN WebView) 안에서 렌더링되는지 여부.
 * iOS 는 UA 가 일반 Safari 와 같아 브리지 존재로만 판단할 수 있다.
 */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  return window.__UANDI_NATIVE__ != null || window.ReactNativeWebView != null;
}

/**
 * 서버의 앱 전용 게이트(middleware)가 앱 요청으로 보는 환경인지 — 브리지, 앱 표식 UA, 앱 표식 쿠키 중 하나.
 * `isNativeApp()`보다 넓다(E2E 는 표식 UA 만 붙이고 브리지는 없다). 기준은 `lib/app-gate.ts`의 `isAppRequest`.
 */
export function isAppClient(): boolean {
  if (typeof window === 'undefined') return false;
  if (isNativeApp()) return true;
  if (navigator.userAgent.includes(APP_UA_MARKER)) return true;
  return document.cookie.split('; ').includes(`${APP_CLIENT_COOKIE}=1`);
}

/**
 * 현재 웹이 어느 클라이언트에서 렌더링되는지(사용 분석의 client_platform 속성용).
 * 안드로이드는 FCM 토큰이 없으면 platform 이 주입되지 않을 수 있어 RN WebView 존재 + UA 로 보완한다.
 * 플로팅 버블(/overlay/quick-add)은 브리지 없는 순수 Android WebView라 UA 의 `wv` 토큰으로 판별한다.
 */
export function getClientPlatform(): FcmTokenPlatform {
  if (typeof window === 'undefined') return 'web';
  const injected = window.__UANDI_NATIVE__?.platform;
  if (injected) return injected;
  const ua = navigator.userAgent;
  if (window.ReactNativeWebView != null) {
    return /Android/i.test(ua) ? 'android' : 'ios';
  }
  if (/Android/i.test(ua) && /; wv\)/.test(ua)) return 'android';
  return 'web';
}
