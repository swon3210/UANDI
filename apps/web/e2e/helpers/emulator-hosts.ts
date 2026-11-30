// E2E 가 붙는 Firebase 에뮬레이터 주소.
// playwright.config.ts 가 E2E_EMULATOR_PORT_OFFSET 으로 계산해 process.env 에 넣는다(기본: 9099/8080).
// 워크트리 전용 에뮬레이터를 쓰는 방법은 docs/05-testing-strategy.md 「워크트리 전용 에뮬레이터」 참고.

export const PROJECT_ID = 'uandi-test';

export const AUTH_EMULATOR = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? 'localhost:9099'}`;
export const FIRESTORE_EMULATOR = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080'}`;

/** Firestore REST 문서 경로의 루트 (…/documents) */
export const FIRESTORE_DOCUMENTS = `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
