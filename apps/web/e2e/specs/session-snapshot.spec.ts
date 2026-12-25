import { expect, type Page } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { ProfileMenuPage } from '../page-objects/ProfileMenuPage';
import {
  patchUserAnnouncementFields,
  seedCashbookEntry,
  seedDefaultCategories,
} from '../helpers/emulator';
import { ANNOUNCEMENTS } from '../../src/content/announcements';

/**
 * 지난 화면 먼저 보여 주기 — docs/12-session-snapshot.md
 * "느린 서버"는 로그인 확인 요청(accounts:lookup)을 붙잡아 만든다. Firestore 조회는 로그인 확인이
 * 끝나야 나가므로, 풀어 줄 때까지 앱은 서버에서 아무것도 받지 못한다.
 */
/** 지출 합계와 AI 요약이 있는 대시보드 지출 탭 */
const EXPENSE_TAB = '/inner/cashbook?group=expense';
const AUTH_LOOKUP = '**/accounts:lookup**';

async function holdServer(page: Page): Promise<() => Promise<void>> {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(AUTH_LOOKUP, async (route) => {
    await released;
    await route.continue().catch(() => {});
  });
  return async () => {
    release();
    await page.unroute(AUTH_LOOKUP);
  };
}

/** 이 기기에 남은 스냅샷 원문. 없으면 null */
function readSnapshot(page: Page): Promise<string | null> {
  return page.evaluate(async () => {
    const exists = (await indexedDB.databases()).some((d) => d.name === 'uandi-session');
    if (!exists) return null;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('uandi-session');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const value = await new Promise<unknown>((resolve, reject) => {
      const req = db.transaction('snapshot').objectStore('snapshot').get('current');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return typeof value === 'string' ? value : null;
  });
}

const addExpense = (coupleId: string, uid: string, amount: number, description: string) =>
  seedCashbookEntry(coupleId, uid, { type: 'expense', amount, category: '식비', description });

/** 화면을 열어 데이터를 받고, 그 내용이 기기에 저장될 때까지 기다린다 */
async function openAndSave(page: Page, path: string, description: string) {
  await page.goto(path);
  await expect.poll(() => readSnapshot(page), { timeout: 20000 }).toContain(description);
}

test.describe('지난 화면 먼저 보여 주기', () => {
  test('다시 열면 서버 응답 전에 지난 화면이 보이고, 응답이 오면 최신 금액으로 바뀐다', async ({
    authedContext: { page, uid, coupleId },
  }) => {
    await seedDefaultCategories(coupleId);
    await addExpense(coupleId, uid, 12000, '어제 본 점심');
    await openAndSave(page, EXPENSE_TAB, '어제 본 점심');
    // 앱이 닫혀 있는 사이 짝꿍이 적었다
    await addExpense(coupleId, uid, 30000, '짝꿍이 적은 저녁');

    const release = await holdServer(page);
    await page.goto(EXPENSE_TAB);
    const total = page.getByTestId('dashboard-total');
    await expect(total).toContainText('12,000');

    await release();
    await expect(total).toContainText('42,000', { timeout: 15000 });
  });

  test('쿠키를 잃은 채 루트로 열어도 지난 대시보드가 바로 보인다', async ({
    authedContext: { page, uid, coupleId },
    context,
  }) => {
    await seedDefaultCategories(coupleId);
    await addExpense(coupleId, uid, 12000, '어제 본 점심');
    await openAndSave(page, '/inner/cashbook', '어제 본 점심');

    await context.clearCookies({ name: 'uandi-auth' });
    const release = await holdServer(page);
    await page.goto('/');
    await expect(page.getByTestId('dashboard-header')).toBeVisible();
    await expect(page.getByText('어제 본 점심')).toBeVisible();
    await release();
  });

  test('로그아웃하면 기기에서 지워져 다시 열어도 지난 화면이 보이지 않는다', async ({
    authedContext: { page, uid, coupleId },
  }) => {
    await seedDefaultCategories(coupleId);
    await addExpense(coupleId, uid, 12000, '어제 본 점심');
    await openAndSave(page, '/inner/cashbook', '어제 본 점심');

    const menu = new ProfileMenuPage(page);
    await menu.open();
    await menu.logout.click();
    await expect(page.getByTestId('google-login-btn')).toBeVisible();
    expect(await readSnapshot(page)).toBeNull();
    // 예약돼 있던 저장이 뒤늦게 되살리지 않는다
    await page.waitForTimeout(1500);
    expect(await readSnapshot(page)).toBeNull();
  });

  test('로그인이 풀린 기기에서는 지난 화면을 치우고 랜딩으로 보낸다', async ({
    authedContext: { page, uid, coupleId },
  }) => {
    await seedDefaultCategories(coupleId);
    await addExpense(coupleId, uid, 12000, '어제 본 점심');
    await openAndSave(page, '/inner/cashbook', '어제 본 점심');

    // 서버에서 계정이 막힌 상황 — 로그인 확인이 거절된다
    await page.route(AUTH_LOOKUP, (route) =>
      route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 400, message: 'USER_DISABLED' } }),
      })
    );
    await page.goto('/inner/cashbook');
    await expect(page.getByTestId('google-login-btn')).toBeVisible();
    await expect.poll(() => readSnapshot(page)).toBeNull();
  });

  test('서버 값을 끝내 못 받으면 옛 금액을 그대로 두지 않고 재시도 화면을 띄운다', async ({
    authedContext: { page, uid, coupleId },
  }) => {
    test.setTimeout(90000); // Firestore 가 오프라인으로 판단하고 재시도하는 시간 포함
    await seedDefaultCategories(coupleId);
    await addExpense(coupleId, uid, 12000, '어제 본 점심');
    await openAndSave(page, '/inner/cashbook', '어제 본 점심');

    await page.route('**/google.firestore.v1.Firestore/**', (route) => route.abort());
    await page.goto('/inner/cashbook');
    await expect(page.getByText('어제 본 점심')).toBeVisible();
    await expect(page.getByTestId('auth-load-error')).toBeVisible({ timeout: 45000 });
  });

  test('지난 화면의 옛 내역으로는 AI 요약을 요청하지 않는다', async ({
    authedContext: { page, uid, coupleId },
  }) => {
    const bodies: string[] = [];
    await page.route('**/api/ai/analyze-category', async (route) => {
      bodies.push(route.request().postData() ?? '');
      await route.fulfill({ status: 200, contentType: 'text/plain', body: '요약' });
    });
    await seedDefaultCategories(coupleId);
    await addExpense(coupleId, uid, 12000, '어제 본 점심');
    // AI 요약은 평소와 비교할 지난 달 기록이 있어야 나온다
    for (const offset of [1, 2, 3]) {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - offset);
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 10000,
        category: '식비',
        date: date.toISOString(),
      });
    }
    await openAndSave(page, EXPENSE_TAB, '어제 본 점심');
    await expect.poll(() => bodies.length).toBeGreaterThan(0);
    await addExpense(coupleId, uid, 30000, '짝꿍이 적은 저녁');
    bodies.length = 0;

    const release = await holdServer(page);
    await page.goto(EXPENSE_TAB);
    await expect(page.getByTestId('dashboard-total')).toContainText('12,000');
    await page.waitForTimeout(1500);
    expect(bodies).toEqual([]);

    await release();
    await expect.poll(() => bodies.length, { timeout: 15000 }).toBeGreaterThan(0);
    expect(bodies[0]).toContain('짝꿍이 적은 저녁');
  });

  test('다른 기기에서 읽은 공지가 지난 화면에서 다시 열리지 않는다', async ({
    authedContext: { page, uid, coupleId },
  }) => {
    await seedDefaultCategories(coupleId);
    await addExpense(coupleId, uid, 12000, '어제 본 점심');
    await openAndSave(page, '/inner/cashbook', '어제 본 점심');
    // 안 읽은 공지가 있는 채로 저장된 화면을 만든다(시트가 열리기 전에 떠난 상황)
    await patchUserAnnouncementFields(uid, { createdAt: new Date('2020-01-01T00:00:00+09:00') });
    await page.goto('/inner/cashbook/history');
    await expect.poll(() => readSnapshot(page), { timeout: 20000 }).toContain('1577804400');
    // 다른 기기에서 읽었다
    await patchUserAnnouncementFields(uid, {
      createdAt: new Date('2020-01-01T00:00:00+09:00'),
      lastSeenAnnouncementId: ANNOUNCEMENTS[0].id,
    });

    const release = await holdServer(page);
    await page.goto('/inner/cashbook');
    await expect(page.getByTestId('dashboard-header')).toBeVisible();
    await page.waitForTimeout(2500);
    await expect(page.getByTestId('announcement-sheet')).toHaveCount(0);
    await release();
    await page.waitForTimeout(2500);
    await expect(page.getByTestId('announcement-sheet')).toHaveCount(0);
  });

  test('값을 자동으로 고치는 화면(예산 위저드)은 지난 화면으로 시작하지 않는다', async ({
    authedContext: { page, uid, coupleId },
  }) => {
    await seedDefaultCategories(coupleId);
    await addExpense(coupleId, uid, 12000, '어제 본 점심');
    await openAndSave(page, '/inner/cashbook', '어제 본 점심');
    expect(await readSnapshot(page)).not.toContain('annualPlan');

    const release = await holdServer(page);
    await page.goto('/inner/cashbook/plan/annual/wizard?step=intro');
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('cashbook-tab-bar')).toHaveCount(0);
    await expect(page.getByRole('radiogroup')).toHaveCount(0);
    await release();
    await expect(page.getByRole('radiogroup')).toBeVisible({ timeout: 15000 });
  });
});
