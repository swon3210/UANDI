import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth as firebaseGetAuth,
  connectAuthEmulator,
  OAuthProvider,
  reauthenticateWithCredential,
  signInWithCredential,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { getFirestore as firebaseGetFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage as firebaseGetStorage, connectStorageEmulator } from 'firebase/storage';
import {
  getMessaging as firebaseGetMessaging,
  isSupported as messagingIsSupported,
  type Messaging,
} from 'firebase/messaging';
import { getFunctions as firebaseGetFunctions, type Functions } from 'firebase/functions';

/**
 * 프로덕션 authDomain(uandi-web.vercel.app)은 안드로이드 앱의 App Links(autoVerify) 도메인이기도 하다.
 * 다른 출처(Vercel Preview 등)에서 로그인 팝업이 이 도메인의 /__/auth/handler 를 열면
 * 크롬이 링크를 앱으로 넘겨 앱이 실행돼 버린다. 그래서 프로덕션이 아닌 *.vercel.app 에서는
 * App Links와 무관한 기본 도메인({projectId}.firebaseapp.com)으로 인증 핸드오프를 한다.
 * (localhost·인앱 WebView 등 그 외 환경은 설정값 그대로)
 */
function resolveAuthDomain(): string | undefined {
  const configured = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (typeof window === 'undefined' || !configured || !projectId) return configured;
  const host = window.location.hostname;
  if (host !== configured && host.endsWith('.vercel.app')) {
    return `${projectId}.firebaseapp.com`;
  }
  return configured;
}

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: resolveAuthDomain(),
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  // 사용 분석(GA4) 스위치 — 없으면 analytics가 아무것도 보내지 않는다(docs/09-analytics.md)
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

let _app: FirebaseApp | undefined;

/** "host:port" 를 [host, port] 로 나눈다. 값이 없으면 기본 포트(firebase.json) */
function emulatorHost(value: string | undefined, defaultPort: number): [string, number] {
  const [host, port] = (value ?? '').split(':');
  return [host || 'localhost', Number(port) || defaultPort];
}

export function getFirebaseApp(): FirebaseApp {
  // Firebase Client SDK는 브라우저 전용 — 서버에서 호출 시 아무 동작도 하지 않음
  if (typeof window === 'undefined') return undefined as unknown as FirebaseApp;
  if (!_app) {
    _app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0]!;

    // 에뮬레이터 연결 (05-testing-strategy.md 참고)
    if (process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === 'true') {
      try {
        connectAuthEmulator(
          firebaseGetAuth(_app),
          `http://${process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST ?? 'localhost:9099'}`,
          { disableWarnings: true }
        );
        // 포트는 .env 로 바꿀 수 있다 — 워크트리 전용 에뮬레이터(docs/05-testing-strategy.md)
        connectFirestoreEmulator(
          firebaseGetFirestore(_app),
          ...emulatorHost(process.env.NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST, 8080)
        );
        connectStorageEmulator(
          firebaseGetStorage(_app),
          ...emulatorHost(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_HOST, 9199)
        );
      } catch {
        // 이미 연결된 경우 무시 (HMR 재연결 방지)
      }

      // Playwright E2E 테스트용: page.evaluate에서 auth 인스턴스 접근
      (window as unknown as Record<string, unknown>).__auth = firebaseGetAuth(_app);
      (window as unknown as Record<string, unknown>).__signInWithEmailAndPassword =
        signInWithEmailAndPassword;
      // Apple 계정으로 로그인한 상태를 만든다(에뮬레이터는 JSON 문자열을 가짜 ID 토큰으로 받는다)
      (window as unknown as Record<string, unknown>).__signInWithAppleIdToken = (idToken: string) =>
        signInWithCredential(
          firebaseGetAuth(_app!),
          new OAuthProvider('apple.com').credential({ idToken })
        );
      // Apple 재인증 결과(UserCredential)를 만든다 — Apple 로그인 화면 없이 탈퇴 흐름을 검증할 때 쓴다
      (window as unknown as Record<string, unknown>).__reauthenticateWithAppleIdToken = (
        idToken: string
      ) => {
        const auth = firebaseGetAuth(_app!);
        if (!auth.currentUser) throw new Error('NOT_AUTHENTICATED');
        return reauthenticateWithCredential(
          auth.currentUser,
          new OAuthProvider('apple.com').credential({ idToken })
        );
      };
    }
  }
  return _app;
}

export const getAuth = () => firebaseGetAuth(getFirebaseApp());
export const getDb = () => firebaseGetFirestore(getFirebaseApp());
export const getStorage = () => firebaseGetStorage(getFirebaseApp());

export const getFunctionsAsia = (): Functions =>
  firebaseGetFunctions(getFirebaseApp(), 'asia-northeast3');

export async function getMessagingIfSupported(): Promise<Messaging | null> {
  if (typeof window === 'undefined') return null;
  if (!(await messagingIsSupported())) return null;
  return firebaseGetMessaging(getFirebaseApp());
}

export { firebaseConfig };
