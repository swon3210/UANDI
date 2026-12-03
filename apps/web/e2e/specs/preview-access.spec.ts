import { expect, test, type Page } from '@playwright/test';
import {
  clearEmulatorData,
  createTestUser,
  seedCoupleWithTwoMembers,
  seedUserDocument,
} from '../helpers/emulator';

/**
 * 프리뷰 테스터 입장 — 프리뷰 배포에서 등록한 계정만 브라우저로 들어온다.
 * (docs/pages/08-get-app.md 「프리뷰 테스터 입장」)
 * E2E 서버는 playwright.config.ts 가 PREVIEW_ALLOWED_EMAILS=user1@test.com 으로 띄운다.
 */
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const ALLOWED_EMAIL = 'user1@test.com';
const OTHER_EMAIL = 'user2@test.com';
const PASSWORD = 'testpassword123';

async function seedTwoUsers() {
  await clearEmulatorData();
  const uid1 = await createTestUser(ALLOWED_EMAIL, PASSWORD);
  const uid2 = await createTestUser(OTHER_EMAIL, PASSWORD);
  const coupleId = await seedCoupleWithTwoMembers(uid1, uid2);
  await seedUserDocument(uid1, ALLOWED_EMAIL, coupleId);
  await seedUserDocument(uid2, OTHER_EMAIL, coupleId);
}

async function signIn(page: Page, email: string) {
  await page.waitForFunction(
    () => typeof (window as any).__signInWithEmailAndPassword === 'function'
  );
  await page.evaluate(
    async ({ email, password }) => {
      const w = window as any;
      await w.__signInWithEmailAndPassword(w.__auth, email, password);
    },
    { email, password: PASSWORD }
  );
}

const isSignedOut = (page: Page) =>
  page.evaluate(() => (window as any).__auth?.currentUser === null);

async function previewCookie(page: Page) {
  const cookies = await page.context().cookies();
  return cookies.find((c) => c.name === 'uandi-preview');
}

test.describe('프리뷰 테스터 입장 — 일반 브라우저', () => {
  test.use({ userAgent: BROWSER_UA });

  test.beforeEach(async ({ context }) => {
    await seedTwoUsers();
    // 대시보드의 첫 진입 투어가 화면을 덮지 않게 한다
    await context.addInitScript(() => window.localStorage.setItem('moa:tour:v1', 'true'));
  });

  test('안내 페이지의 프리뷰 테스터 로그인 링크가 가려던 경로를 이어 준다', async ({ page }) => {
    await page.goto('/inner/cashbook/history');
    await expect(page).toHaveURL(/\/get-app\?next=/);

    const link = page.getByTestId('preview-access-link');
    await expect(link).toBeVisible();
    await link.click();

    await expect(page).toHaveURL(/\/preview-access\?next=%2Finner%2Fcashbook%2Fhistory$/);
    await expect(page.getByTestId('preview-access-page')).toBeVisible();
    await expect(page.getByTestId('preview-access-google')).toBeVisible();
    await expect(page.getByTestId('preview-access-apple')).toBeVisible();
  });

  test('등록된 계정으로 로그인하면 가려던 화면이 열리고 이후 안내를 거치지 않는다', async ({
    page,
  }) => {
    await page.goto('/preview-access?next=%2Finner%2Fcashbook%2Fhistory');
    await signIn(page, ALLOWED_EMAIL);

    await page.waitForURL(/\/inner\/cashbook\/history$/, { timeout: 30000 });
    await expect(page.getByTestId('cashbook-header')).toBeVisible({ timeout: 20000 });

    const cookie = await previewCookie(page);
    expect(cookie?.value).toBe('1');
    expect(cookie?.httpOnly).toBe(true);

    // 새로 열어도 안내로 가지 않고, 다시 확인을 거친 뒤에도 그대로 로그인돼 있다
    await page.goto('/inner/cashbook');
    await expect(page.getByTestId('dashboard-header')).toBeVisible({ timeout: 20000 });
    await expect(page).toHaveURL(/\/inner\/cashbook$/);
  });

  test('등록되지 않은 계정은 로그아웃되고 거절 안내가 보인다', async ({ page }) => {
    await page.goto('/preview-access');
    await signIn(page, OTHER_EMAIL);

    await expect(page.getByTestId('preview-access-denied')).toBeVisible({ timeout: 30000 });
    await expect(page).toHaveURL(/\/preview-access\?denied=1$/);
    await expect.poll(() => isSignedOut(page)).toBe(true);
    // 다른 계정으로 다시 시도할 수 있다
    await expect(page.getByTestId('preview-access-google')).toBeVisible();

    expect(await previewCookie(page)).toBeUndefined();
    const res = await page.request.get('/inner/cashbook', { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers().location).toContain('/get-app');
  });

  test('통과한 브라우저에서 다른 계정으로 로그인하면 로그아웃되고 거절 안내로 간다', async ({
    page,
  }) => {
    await page.goto('/preview-access');
    await signIn(page, ALLOWED_EMAIL);
    await expect(page.getByTestId('dashboard-header')).toBeVisible({ timeout: 30000 });

    // 로그아웃하면 랜딩(로그인 화면)이 보인다 — 쿠키가 남아 있어 게이트는 통과한다
    await page.evaluate(() => (window as any).__auth.signOut());
    await page.goto('/');
    await expect(page.getByTestId('google-login-btn')).toBeVisible({ timeout: 20000 });

    await signIn(page, OTHER_EMAIL);
    await expect(page.getByTestId('preview-access-denied')).toBeVisible({ timeout: 30000 });
    await expect.poll(() => isSignedOut(page)).toBe(true);
    expect(await previewCookie(page)).toBeUndefined();
  });

  test('토큰 없이는 쿠키를 받을 수 없다', async ({ request }) => {
    const res = await request.post('/api/preview-access');
    expect(res.status()).toBe(401);
    expect(res.headers()['set-cookie'] ?? '').not.toContain('uandi-preview=1');

    const forged = await request.post('/api/preview-access', {
      headers: { authorization: 'Bearer not-a-token' },
    });
    expect(forged.status()).toBe(401);
  });
});

test.describe('프리뷰 테스터 입장 — 앱(WebView)', () => {
  test('앱에서는 등록되지 않은 계정도 그대로 로그인된다', async ({ page, context }) => {
    await seedTwoUsers();
    await context.addInitScript(() => window.localStorage.setItem('moa:tour:v1', 'true'));

    // 기본 UA = playwright.config.ts 의 앱 표식 UA
    await page.goto('/');
    await signIn(page, OTHER_EMAIL);

    await expect(page.getByTestId('dashboard-header')).toBeVisible({ timeout: 30000 });
    // 확인 요청이 돌 시간을 준 뒤에도 로그인 상태가 유지된다
    await page.waitForTimeout(3000);
    expect(await isSignedOut(page)).toBe(false);
    await expect(page).toHaveURL(/\/inner\/cashbook$/);
  });
});
