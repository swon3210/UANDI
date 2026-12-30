import {
  initializeAnalytics,
  isSupported,
  logEvent,
  setAnalyticsCollectionEnabled,
  setDefaultEventParameters,
  setUserId,
  setUserProperties,
  type Analytics,
} from 'firebase/analytics';
import { isAdminHost } from '@/lib/admin/admin-host';
import { isFeatureUsageStarted } from '@/lib/feature-usage-start';
import { firebaseConfig, getFirebaseApp } from '@/lib/firebase/config';
import { getClientPlatform } from '@/lib/native';

/**
 * 사용 분석(Firebase Analytics / GA4). 명세: docs/09-analytics.md
 *
 * - 이용 기록 보내기에 동의한 로그인 사용자만 보낸다. 동의 전에는 GA 를 불러오지도 않는다.
 * - measurementId 가 없거나 에뮬레이터 모드면 아무것도 보내지 않는다(로컬·E2E·Preview 오염 방지).
 * - 금액·메모·카테고리 이름 같은 가계부 내용과 개인 식별 정보는 보내지 않는다.
 *   파라미터는 아래 타입에 정의한 enum·개수만 허용한다.
 */

export type EntriesAddedSource = 'history' | 'bubble' | 'import' | 'assistant';

/** 서비스 목적에 직접 답하는 가계부 기능만 둔다(docs/12-metrics.md). 값마다 무엇을 세는지는 docs/09-analytics.md 「feature_used」 표에 적는다. */
export type FeatureName =
  | 'entry_add'
  | 'calendar_view'
  | 'prediction_review'
  | 'recurrence'
  | 'budget'
  | 'forecast_plan'
  | 'forecast_balance'
  | 'nudge'
  | 'assistant_chat';

/** 화면에서 직접 했는지, 말랑이 대화에서 했는지 */
export type FeatureVia = 'screen' | 'assistant';

type AnalyticsEvents = {
  sign_up: { method: 'google' | 'apple' | 'other' };
  couple_created: undefined;
  couple_joined: undefined;
  entries_added: { source: EntriesAddedSource; count: number };
  annual_plan_created: undefined;
  feedback_submit: { type: 'bug' | 'idea' | 'other' };
  feature_used: { feature: FeatureName; via: FeatureVia };
};

let analyticsPromise: Promise<Analytics | null> | null = null;
let initialPageViewSkipped = false;
let consentGranted = false;

function isAnalyticsEnabled(): boolean {
  return (
    !!firebaseConfig.measurementId &&
    process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR !== 'true' &&
    // 어드민 도메인의 운영자 사용은 서비스 이용 통계에 섞지 않는다
    !isAdminHost(window.location.host)
  );
}

/** GA로 보낼 경로. 초대 코드처럼 사용자 값이 들어가는 세그먼트를 가린다. */
export function sanitizePath(pathname: string): string {
  return pathname.replace(/^\/invite\/[^/]+/, '/invite/:code');
}

// gtag 은 모든 이벤트에 현재 URL(쿼리스트링 포함)을 붙이므로, 정리한 URL로 덮어쓴다.
function setSanitizedLocation(pathname: string): { page_location: string; page_path: string } {
  const page_path = sanitizePath(pathname);
  const page_location = `${window.location.origin}${page_path}`;
  setDefaultEventParameters({ page_location });
  return { page_location, page_path };
}

function loadAnalytics(): Promise<Analytics | null> {
  if (analyticsPromise) return analyticsPromise;
  analyticsPromise = (async () => {
    if (typeof window === 'undefined' || !isAnalyticsEnabled()) return null;
    if (!(await isSupported())) return null;
    // 초기화 전에 지정한 기본 파라미터는 config 직후 첫 이벤트 전에 적용된다.
    setSanitizedLocation(window.location.pathname);
    // 화면 이동 시 page_view 는 trackPageView 로 직접 보낸다. 단, 첫 로드는 gtag 가
    // send_page_view: false 를 무시하고 위의 정리된 page_location 으로 자동 전송한다(trackPageView 참고).
    return initializeAnalytics(getFirebaseApp(), { config: { send_page_view: false } });
  })().catch(() => null);
  return analyticsPromise;
}

/** GA 가 심은 쿠키(_ga, _ga_<측정 ID>)를 지운다. 어느 상위 도메인에 심었는지 모르므로 차례로 지운다. */
function clearAnalyticsCookies(): void {
  const names = document.cookie
    .split(';')
    .map((cookie) => cookie.split('=')[0].trim())
    .filter((name) => name === '_ga' || name.startsWith('_ga_'));
  const labels = window.location.hostname.split('.');
  const domains = ['', ...labels.map((_, i) => `; domain=.${labels.slice(i).join('.')}`)];
  for (const name of names) {
    for (const domain of domains) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
}

/** 이용 기록 보내기 동의를 반영한다. 끄면 그 자리에서 전송을 멈추고 분석용 쿠키를 지운다. */
export function setAnalyticsConsent(granted: boolean): void {
  consentGranted = granted;
  if (!granted) clearAnalyticsCookies();
  // 이미 GA 를 불러왔으면 gtag 가 스스로 보내는 것까지 켜고 끈다. 그사이 답이 또 바뀔 수 있어 최신 값을 쓴다.
  void analyticsPromise?.then((analytics) => {
    if (!analytics) return;
    setAnalyticsCollectionEnabled(analytics, consentGranted);
    if (!consentGranted) clearAnalyticsCookies();
  });
}

export function trackEvent<K extends keyof AnalyticsEvents>(
  name: K,
  ...params: AnalyticsEvents[K] extends undefined ? [] : [AnalyticsEvents[K]]
): void {
  if (!consentGranted) return;
  if (process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === 'true') recordForTest(name, params[0]);
  // 방침 시행일 전에는 GA로 보내지 않는다. 시행일이 지나면 이 줄과 feature-usage-start 를 지워도 된다.
  if (name === 'feature_used' && !isFeatureUsageStarted(Date.now())) return;
  void loadAnalytics().then((analytics) => {
    if (analytics && consentGranted) logEvent(analytics, name as string, params[0]);
  });
}

/** 에뮬레이터 모드에서는 GA로 보내지 않는 대신 E2E 가 읽을 수 있게 쌓아 둔다. */
function recordForTest(name: string, params: unknown): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { __analyticsEvents?: { name: string; params: unknown }[] };
  (w.__analyticsEvents ??= []).push({ name, params });
}

/** 기능을 써서 저장·전송에 성공했을 때 한 번 부른다(건수와 상관없이 행동 하나에 1회). */
export function trackFeature(feature: FeatureName, via: FeatureVia): void {
  trackEvent('feature_used', { feature, via });
}

/** 내역 추가 성공. 경로·건수(`entries_added`)와 기능 순위용 `entry_add` 를 함께 남긴다. */
export function trackEntriesAdded(source: EntriesAddedSource, count: number): void {
  trackEvent('entries_added', { source, count });
  trackFeature('entry_add', source === 'assistant' ? 'assistant' : 'screen');
}

export function trackPageView(pathname: string): void {
  if (!consentGranted) return;
  void loadAnalytics().then((analytics) => {
    if (!analytics || !consentGranted) return;
    const location = setSanitizedLocation(pathname);
    // 첫 로드의 page_view 는 gtag 가 이미 자동으로 보냈다 — 또 보내면 화면당 2회로 집계된다(2026-11-11 프로덕션 확인).
    if (!initialPageViewSkipped) {
      initialPageViewSkipped = true;
      return;
    }
    logEvent(analytics, 'page_view', location);
  });
}

/** 동의한 로그인 사용자를 식별한다(user_id = Firebase uid). */
export function identifyUser(user: { uid: string; hasCouple: boolean }): void {
  if (!consentGranted) return;
  void loadAnalytics().then((analytics) => {
    if (!analytics || !consentGranted) return;
    // global: gtag 'set' 으로 보낸다. 기본값('config' update)은 현재 gtag.js 에서 이후 이벤트에
    // uid·up.* 가 붙지 않는 것을 프로덕션에서 확인했다(2026-11-11).
    setUserId(analytics, user.uid, { global: true });
    setUserProperties(
      analytics,
      {
        client_platform: getClientPlatform(),
        has_couple: String(user.hasCouple),
      },
      { global: true }
    );
  });
}

export function signUpMethod(providerId: string | undefined): AnalyticsEvents['sign_up']['method'] {
  if (providerId === 'google.com') return 'google';
  if (providerId === 'apple.com') return 'apple';
  return 'other';
}
