import { test as base, type Page, type BrowserContext } from '@playwright/test';
import {
  clearEmulatorData,
  createAppleTestUser,
  createTestUser,
  fakeAppleIdToken,
  seedUserDocument,
  seedCoupleWithTwoMembers,
  seedAdminConfig,
} from '../helpers/emulator';

const EMAIL_1 = 'user1@test.com';
const EMAIL_2 = 'user2@test.com';
const PASSWORD = 'testpassword123';
/** 가짜 Apple 계정의 고유 id(sub) — 같은 값이면 에뮬레이터가 같은 계정으로 본다 */
const APPLE_SUB_1 = 'apple-sub-user1';

// 브라우저에서 Firebase Auth Emulator로 이메일/비밀번호 로그인
// 앱이 에뮬레이터 모드일 때 config.ts에서 window.__auth를 노출함
async function signInOnPage(page: Page, email: string, password: string) {
  await page.waitForFunction(
    () => typeof (window as any).__signInWithEmailAndPassword === 'function',
    { timeout: 10000 }
  );
  await page.evaluate(
    async ({ email, password }) => {
      const w = window as any;
      await w.__signInWithEmailAndPassword(w.__auth, email, password);
    },
    { email, password }
  );
}

/**
 * 말랑 가계부 온보딩 투어 자동 노출 플래그(localStorage)를 미리 seen=true로 심는다.
 * 대시보드에 진입하는 모든 인증 테스트에서 투어 오버레이가 떠 클릭을 가로채는 것을 막는다.
 * 투어 자체를 검증하는 spec은 test.use({ seedTourSeen: false })로 해제한다.
 */
async function maybeSeedTourSeen(context: BrowserContext, seed: boolean) {
  if (!seed) return;
  await context.addInitScript(() => {
    window.localStorage.setItem('moa:tour:v1', 'true');
  });
}

/**
 * (구) 올해 예산 자동 진입 플래그. 자동 진입은 2026-11에 폐지돼(대시보드 권유 카드로 대체)
 * 앱은 더 이상 이 키를 읽지 않는다. 옵션은 기존 spec 호환을 위해 남겨 둔다.
 */
async function maybeSeedAnnualPlanPrompted(context: BrowserContext, seed: boolean) {
  if (!seed) return;
  await context.addInitScript(() => {
    window.localStorage.setItem(`moa:annual-plan-prompt:${new Date().getFullYear()}`, 'true');
  });
}

/** twoUserAuthedContext·authedContext 의 짝꿍(user2)으로 다른 브라우저 컨텍스트에서 로그인한다. */
export async function signInAsPartner(page: Page) {
  await maybeSeedTourSeen(page.context(), true);
  await page.goto('/');
  await signInOnPage(page, EMAIL_2, PASSWORD);
  await page.waitForSelector('[data-testid="dashboard-header"]', { timeout: 15000 });
}

type AuthContext = {
  page: Page;
  uid: string;
  coupleId: string;
};

type TwoUserAuthContext = {
  page: Page;
  uid1: string;
  uid2: string;
  coupleId: string;
};

type Fixtures = {
  // 로그인 O, coupleId 없음 → 온보딩 테스트용
  noCoupleAuthedPage: Page;
  // 로그인 O, coupleId 있음 → 대시보드 / 사진 / 가계부 테스트용
  authedPage: Page;
  // authedPage와 동일하지만 uid, coupleId도 함께 제공
  authedContext: AuthContext;
  // authedContext와 같지만 로그인한 계정이 Apple 계정(providerId: apple.com) — Apple 연결 끊기 테스트용
  appleAuthedContext: AuthContext;
  // 두 유저의 uid를 모두 제공 (업로더 구분 테스트용)
  twoUserAuthedContext: TwoUserAuthContext;
  // 로그인한 uid를 config/admins/{uid} 문서로 admin 등록한 컨텍스트
  adminAuthedContext: AuthContext;
};

type TourFixtureOptions = {
  /** 튜토리얼 자동 노출 플래그를 미리 심을지 여부 (기본 true → 자동 노출 비활성) */
  seedTourSeen: boolean;
  /** 올해 목표 자동 진입 플래그를 미리 심을지 여부 (기본 true → 자동 진입 비활성) */
  seedAnnualPlanPrompted: boolean;
  /** authedContext·twoUserAuthedContext 로그인 계정의 이용 기록 보내기 답 (기본 false → 보내지 않음, null → 아직 묻지 않음) */
  seedAnalyticsConsent: boolean | null;
};

export const test = base.extend<Fixtures & TourFixtureOptions>({
  seedTourSeen: [true, { option: true }],
  seedAnnualPlanPrompted: [true, { option: true }],
  seedAnalyticsConsent: [false, { option: true }],

  noCoupleAuthedPage: async ({ page, context, seedTourSeen }, use) => {
    await clearEmulatorData();
    // 이전 테스트에서 남은 쿠키 제거 (미들웨어가 잘못 리다이렉트하지 않도록)
    await context.clearCookies();
    const uid = await createTestUser(EMAIL_1, PASSWORD);
    await seedUserDocument(uid, EMAIL_1, null, { displayName: '세진' });

    // "먼저 시작하기"로 대시보드에 들어가는 온보딩 테스트가 투어 오버레이에 가려지지 않도록
    await maybeSeedTourSeen(context, seedTourSeen);
    await page.goto('/');
    await signInOnPage(page, EMAIL_1, PASSWORD);
    await page.waitForURL('**/onboarding');

    await use(page);
  },

  authedPage: async ({ page, context, seedTourSeen, seedAnnualPlanPrompted }, use) => {
    await clearEmulatorData();
    // 이전 테스트에서 남은 쿠키 제거 (미들웨어가 잘못 리다이렉트하지 않도록)
    await context.clearCookies();

    const uid1 = await createTestUser(EMAIL_1, PASSWORD);
    const uid2 = await createTestUser(EMAIL_2, PASSWORD);
    const coupleId = await seedCoupleWithTwoMembers(uid1, uid2);
    await seedUserDocument(uid1, EMAIL_1, coupleId);
    await seedUserDocument(uid2, EMAIL_2, coupleId);

    await maybeSeedTourSeen(context, seedTourSeen);
    await maybeSeedAnnualPlanPrompted(context, seedAnnualPlanPrompted);
    await page.goto('/');
    await signInOnPage(page, EMAIL_1, PASSWORD);
    // 로그인 후 AuthInit이 coupleId를 감지하고 대시보드를 렌더링할 때까지 대기
    await page.waitForSelector('[data-testid="dashboard-header"]', { timeout: 15000 });

    await use(page);
  },

  authedContext: async (
    { page, context, seedTourSeen, seedAnnualPlanPrompted, seedAnalyticsConsent },
    use
  ) => {
    await clearEmulatorData();
    await context.clearCookies();

    const uid1 = await createTestUser(EMAIL_1, PASSWORD);
    const uid2 = await createTestUser(EMAIL_2, PASSWORD);
    const coupleId = await seedCoupleWithTwoMembers(uid1, uid2);
    await seedUserDocument(uid1, EMAIL_1, coupleId, { analyticsConsent: seedAnalyticsConsent });
    await seedUserDocument(uid2, EMAIL_2, coupleId);

    await maybeSeedTourSeen(context, seedTourSeen);
    await maybeSeedAnnualPlanPrompted(context, seedAnnualPlanPrompted);
    await page.goto('/');
    await signInOnPage(page, EMAIL_1, PASSWORD);
    await page.waitForSelector('[data-testid="dashboard-header"]', { timeout: 15000 });

    await use({ page, uid: uid1, coupleId });
  },

  appleAuthedContext: async ({ page, context, seedTourSeen, seedAnnualPlanPrompted }, use) => {
    await clearEmulatorData();
    await context.clearCookies();

    const uid1 = await createAppleTestUser(EMAIL_1, APPLE_SUB_1);
    const uid2 = await createTestUser(EMAIL_2, PASSWORD);
    const coupleId = await seedCoupleWithTwoMembers(uid1, uid2);
    await seedUserDocument(uid1, EMAIL_1, coupleId);
    await seedUserDocument(uid2, EMAIL_2, coupleId);

    await maybeSeedTourSeen(context, seedTourSeen);
    await maybeSeedAnnualPlanPrompted(context, seedAnnualPlanPrompted);
    await page.goto('/');
    await page.waitForFunction(
      () => typeof (window as any).__signInWithAppleIdToken === 'function',
      { timeout: 10000 }
    );
    await page.evaluate(
      (idToken) => (window as any).__signInWithAppleIdToken(idToken),
      fakeAppleIdToken(EMAIL_1, APPLE_SUB_1)
    );
    await page.waitForSelector('[data-testid="dashboard-header"]', { timeout: 15000 });

    await use({ page, uid: uid1, coupleId });
  },

  twoUserAuthedContext: async (
    { page, context, seedTourSeen, seedAnnualPlanPrompted, seedAnalyticsConsent },
    use
  ) => {
    await clearEmulatorData();
    await context.clearCookies();

    const uid1 = await createTestUser(EMAIL_1, PASSWORD);
    const uid2 = await createTestUser(EMAIL_2, PASSWORD);
    const coupleId = await seedCoupleWithTwoMembers(uid1, uid2);
    await seedUserDocument(uid1, EMAIL_1, coupleId, {
      displayName: 'User 1',
      photoURL: 'https://example.com/user1.jpg',
      analyticsConsent: seedAnalyticsConsent,
    });
    await seedUserDocument(uid2, EMAIL_2, coupleId, {
      displayName: 'User 2',
      photoURL: 'https://example.com/user2.jpg',
    });

    await maybeSeedTourSeen(context, seedTourSeen);
    await maybeSeedAnnualPlanPrompted(context, seedAnnualPlanPrompted);
    await page.goto('/');
    await signInOnPage(page, EMAIL_1, PASSWORD);
    await page.waitForSelector('[data-testid="dashboard-header"]', { timeout: 15000 });

    await use({ page, uid1, uid2, coupleId });
  },

  adminAuthedContext: async ({ page, context, seedTourSeen, seedAnnualPlanPrompted }, use) => {
    await clearEmulatorData();
    await context.clearCookies();

    const uid1 = await createTestUser(EMAIL_1, PASSWORD);
    const uid2 = await createTestUser(EMAIL_2, PASSWORD);
    const coupleId = await seedCoupleWithTwoMembers(uid1, uid2);
    await seedUserDocument(uid1, EMAIL_1, coupleId);
    await seedUserDocument(uid2, EMAIL_2, coupleId);
    await seedAdminConfig(uid1);

    await maybeSeedTourSeen(context, seedTourSeen);
    await maybeSeedAnnualPlanPrompted(context, seedAnnualPlanPrompted);
    await page.goto('/');
    await signInOnPage(page, EMAIL_1, PASSWORD);
    await page.waitForSelector('[data-testid="dashboard-header"]', { timeout: 15000 });

    await use({ page, uid: uid1, coupleId });
  },
});
