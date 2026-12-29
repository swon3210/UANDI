import { expect, type Page } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import {
  createTestUser,
  getCoreMetricsSnapshotRaw,
  seedCashbookEntry,
  seedCoreMetricsSnapshot,
  seedUserDocument,
} from '../helpers/emulator';
import { FIRESTORE_DOCUMENTS } from '../helpers/emulator-hosts';

// 어드민 지표 탭 — docs/pages/11-admin-metrics.md
// .env.test: ADMIN_EMAILS·METRICS_EXCLUDE_EMAILS 는 admin@test.com, GA 는 정해 둔 응답(USE_GA_MOCK)

const ADMIN_EMAIL = 'admin@test.com';
const PASSWORD = 'testpassword123';

async function openMetricsAsAdmin(page: Page) {
  const adminUid = await createTestUser(ADMIN_EMAIL, PASSWORD);
  await seedUserDocument(adminUid, ADMIN_EMAIL, null);
  await page.evaluate(
    async ({ email, password }) => {
      const w = window as any;
      await w.__auth.signOut();
      await w.__signInWithEmailAndPassword(w.__auth, email, password);
    },
    { email: ADMIN_EMAIL, password: PASSWORD }
  );
  // 커플 없는 계정은 / 에서 온보딩으로 가므로, 온보딩 도착을 로그인 전환 완료 신호로 쓴다.
  await page.goto('/');
  await page.waitForURL('**/onboarding', { timeout: 15000 });
  await page.goto('/admin');
  await page.getByTestId('admin-tab-metrics').click();
}

const idToken = (page: Page) =>
  page.evaluate(() => (window as any).__auth.currentUser.getIdToken() as Promise<string>);

test.describe('어드민 지표 (/admin 「지표」 탭)', () => {
  test('잰 값이 없으면 지금 재고, 합계만 저장해 보여준다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 987654,
      description: '비밀 메모',
    });
    await openMetricsAsAdmin(page);

    await expect(page.getByText('아직 잰 값이 없어요')).toBeVisible();
    await page.getByTestId('admin-metrics-measure').click();

    const alive = page.getByTestId('admin-metrics-alive');
    await expect(alive.getByTestId('admin-metrics-alive-all')).toHaveText('1');
    await expect(alive).toContainText('커플 1');
    await expect(alive).toContainText('혼자 0');
    await expect(alive).toContainText('내일부터 추이가 쌓여요');

    // 운영자 계정은 METRICS_EXCLUDE_EMAILS 로 빠져 가입자는 커플 두 명뿐이다
    const indicators = page.getByTestId('admin-metrics-indicators');
    await expect(indicators.getByTestId('admin-metric-connection')).toContainText('(2/2)');
    await expect(indicators.getByTestId('admin-metric-activation')).toContainText('대상 없음');
    await expect(page.getByTestId('admin-metrics-rhythm')).toBeVisible();

    const saved = await getCoreMetricsSnapshotRaw();
    expect(saved).not.toBeNull();
    expect(saved).not.toContain('987654');
    expect(saved).not.toContain('비밀 메모');
    expect(saved).not.toContain('@test.com');
    expect(saved).not.toContain(uid);
  });

  test('저장된 값으로 추이와 7일 전과의 차이를 보여주고, 다시 재면 오늘 값을 덮어쓴다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCoreMetricsSnapshot(7, 3);
    await openMetricsAsAdmin(page);

    // 마지막으로 잰 지 7일 → 자동 측정이 멈췄다는 경고
    await expect(page.getByTestId('admin-metrics-stale')).toContainText('7일째 새 값이 없어요');
    await page.getByTestId('admin-metrics-measure').click();
    await expect(page.getByTestId('admin-metrics-stale')).toHaveCount(0);

    const alive = page.getByTestId('admin-metrics-alive');
    await expect(alive.getByTestId('admin-metrics-alive-all')).toHaveText('0');
    await expect(alive).toContainText('7일 전보다 3개 줄었어요');
    await expect(alive.getByTestId('admin-metrics-trend').locator('svg').first()).toBeVisible();

    await seedCashbookEntry(coupleId, uid, { type: 'expense', amount: 1000 });
    await page.getByTestId('admin-metrics-measure').click();
    await expect(alive.getByTestId('admin-metrics-alive-all')).toHaveText('1');
    await expect(alive).toContainText('7일 전보다 2개 줄었어요');
  });

  test('같은 7일의 GA 값을 함께 보여준다', async ({ authedContext }) => {
    const { page } = authedContext;
    await openMetricsAsAdmin(page);
    await page.getByTestId('admin-metrics-measure').click();

    const ga = page.getByTestId('admin-metrics-ga');
    await expect(ga.getByTestId('admin-ga-active-users')).toContainText('20명');
    await expect(ga.getByTestId('admin-ga-steps')).toContainText('가입');
    await expect(ga.getByTestId('admin-ga-features').getByRole('row').nth(1)).toContainText(
      '내역 추가'
    );
    await expect(ga.getByTestId('admin-ga-pages')).toContainText('대시보드');
  });

  test('GA가 연결되지 않았거나 실패해도 핵심 지표는 보인다', async ({ authedContext }) => {
    const { page } = authedContext;
    let mode: 'error' | 'off' = 'error';
    await page.route('**/api/admin/metrics/ga*', (route) =>
      mode === 'error'
        ? route.fulfill({ status: 502, json: { error: 'GA4 속성에 서비스 계정을 추가해 주세요' } })
        : route.fulfill({ json: { report: null } })
    );
    await openMetricsAsAdmin(page);
    await page.getByTestId('admin-metrics-measure').click();

    const ga = page.getByTestId('admin-metrics-ga');
    await expect(page.getByTestId('admin-metrics-alive-all')).toHaveText('0');
    await expect(ga).toContainText('GA4 속성에 서비스 계정을 추가해 주세요');

    mode = 'off';
    await ga.getByRole('button', { name: '다시 시도' }).click();
    await expect(ga).toContainText('GA4_PROPERTY_ID');
    await expect(page.getByTestId('admin-metrics-alive-all')).toHaveText('0');
  });
});

test.describe('지표 API 접근 제어', () => {
  test('운영자가 아니면 읽지도 재지도 못하고, 저장된 문서를 직접 읽을 수도 없다', async ({
    authedContext,
  }) => {
    const { page } = authedContext;
    const date = await seedCoreMetricsSnapshot(0, 1);
    const headers = { Authorization: `Bearer ${await idToken(page)}` };
    for (const res of [
      await page.request.get('/api/admin/metrics', { headers }),
      await page.request.post('/api/admin/metrics', { headers }),
      await page.request.get(`/api/admin/metrics/ga?to=${date}`, { headers }),
    ])
      expect(res.status()).toBe(403);
    expect((await page.request.get('/api/admin/metrics')).status()).toBe(401);

    const direct = await fetch(`${FIRESTORE_DOCUMENTS}/coreMetricsSnapshots/${date}`, { headers });
    expect(direct.status).toBe(403);
  });

  test('크론 경로는 맞는 비밀값으로만 재서 저장한다', async ({ authedContext }) => {
    const { page } = authedContext;
    const call = (authorization?: string) =>
      page.request.get('/api/cron/core-metrics', {
        headers: authorization ? { Authorization: authorization } : {},
      });
    expect((await call()).status()).toBe(401);
    expect((await call('Bearer wrong')).status()).toBe(401);
    expect(await getCoreMetricsSnapshotRaw()).toBeNull();

    expect((await call('Bearer test-cron-secret')).status()).toBe(200);
    expect(await getCoreMetricsSnapshotRaw()).not.toBeNull();
  });
});
