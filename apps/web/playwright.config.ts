import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const isHeaded = process.argv.includes('--headed');

// .env.test 파일에서 환경변수를 로드
function loadEnvFile(filePath: string): Record<string, string> {
  const env: Record<string, string> = {};
  try {
    const content = readFileSync(resolve(__dirname, filePath), 'utf-8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const [key, ...rest] = trimmed.split('=');
      if (key) env[key] = rest.join('=');
    }
  } catch {
    // 파일 없으면 무시
  }
  return env;
}

const testEnv = loadEnvFile('.env.test');

// 앱 전용 게이트(docs/pages/08-get-app.md)를 켠 채로 테스트한다. 모든 테스트는 기본적으로
// 앱(WebView) 요청으로 보이도록 UA 에 앱 표식을 붙이고, 게이트 자체를 검증하는 spec(app-gate)만
// test.use({ userAgent }) 로 일반 브라우저 UA 를 쓴다. 표식 문자열은 src/lib/app-gate.ts 와 같아야 한다.
const withAppMarker = (userAgent: string) => `${userAgent} UANDI-App/e2e`;

// E2E 전용 포트 — 수동 dev 서버(3000)와 충돌 방지.
// 워크트리 여러 개가 같은 머신에서 돌 때는 E2E_PORT 로 바꿔 다른 워크트리의 서버를 재사용하지 않게 한다.
const E2E_PORT = Number(process.env.E2E_PORT ?? 3100);

// 에뮬레이터 포트 오프셋 — 워크트리 전용 에뮬레이터(`pnpm emulators:isolated`)를 띄웠을 때 같은 값을 준다.
// 0(기본)이면 공용 에뮬레이터(9099/8080/9199). 다른 워크트리의 E2E 가 데이터를 지우는 것을 피할 수 있다.
const EMULATOR_PORT_OFFSET = Number(process.env.E2E_EMULATOR_PORT_OFFSET ?? 0);
const emulatorHost = (port: number) => `localhost:${port + EMULATOR_PORT_OFFSET}`;
const emulatorEnv = {
  FIREBASE_AUTH_EMULATOR_HOST: emulatorHost(9099),
  FIRESTORE_EMULATOR_HOST: emulatorHost(8080),
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST: emulatorHost(9099),
  NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST: emulatorHost(8080),
  NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_HOST: emulatorHost(9199),
};
// 테스트 헬퍼(e2e/helpers/emulator-hosts.ts)도 같은 주소를 읽는다 — 워커는 이 설정 파일을 다시 읽는다.
Object.assign(process.env, emulatorEnv);

export default defineConfig({
  globalSetup: './e2e/global-setup.ts',
  testDir: './e2e/specs',
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: 'html',
  ...(isHeaded && { timeout: 60000 }),
  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    // 브라우저 Accept-Language·navigator.language 를 한국어로 고정한다.
    // 앱이 쿠키가 없으면 Accept-Language 로 언어를 고르므로(docs/10-i18n.md), 없으면 Chromium 기본(en-US)로 영어가 뜬다.
    locale: 'ko-KR',
    trace: 'on-first-retry',
    ...(isHeaded && {
      launchOptions: { slowMo: 1000 },
      actionTimeout: 30000,
    }),
  },
  ...(isHeaded && {
    expect: { timeout: 30000 },
  }),
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        userAgent: withAppMarker(devices['Desktop Chrome'].userAgent),
      },
    },
    {
      name: 'Mobile Chrome',
      use: {
        ...devices['Pixel 5'],
        userAgent: withAppMarker(devices['Pixel 5'].userAgent),
      },
    },
  ],
  webServer: {
    command: `pnpm next dev --port ${E2E_PORT}`,
    url: `http://localhost:${E2E_PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
    env: {
      ...Object.fromEntries(
        Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] != null)
      ),
      ...testEnv,
      ...emulatorEnv,
      APP_ONLY_GATE: 'on',
      // 프리뷰 테스터 입장(docs/pages/08-get-app.md)도 켠다. 테스트 계정 user1 만 등록돼 있다.
      PREVIEW_ALLOWED_EMAILS: 'user1@test.com',
    },
  },
});
