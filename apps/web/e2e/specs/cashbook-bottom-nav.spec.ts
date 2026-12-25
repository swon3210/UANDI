import { expect, type Page } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { seedPrediction } from '../helpers/emulator';

// 가계부 하단 탭. 명세: docs/pages/inner/cashbook-bottom-nav.md

type Tab = 'dashboard' | 'history' | 'cashflow';

const PATHS: Record<Tab, RegExp> = {
  dashboard: /\/inner\/cashbook(\?.*)?$/,
  history: /\/inner\/cashbook\/history(\?.*)?$/,
  cashflow: /\/inner\/cashbook\/cashflow(\?.*)?$/,
};

const tab = (page: Page, id: Tab) => page.getByTestId(`cashbook-tab-${id}`);

async function openTab(page: Page, id: Tab) {
  await tab(page, id).click();
  await page.waitForURL(PATHS[id], { timeout: 60000 });
  await expect(tab(page, id)).toHaveAttribute('aria-current', 'page');
}

test.describe('가계부 하단 탭', () => {
  test('탭으로 세 화면을 오가고 지금 화면의 탭이 활성으로 표시된다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook');
    await expect(tab(authedPage, 'dashboard')).toHaveAttribute('aria-current', 'page');

    await openTab(authedPage, 'history');
    await expect(tab(authedPage, 'dashboard')).not.toHaveAttribute('aria-current', 'page');
    await openTab(authedPage, 'cashflow');
    await expect(authedPage.getByTestId('forecast-summary')).toBeVisible();
    await openTab(authedPage, 'dashboard');
    await expect(authedPage.getByTestId('dashboard-header')).toBeVisible();
  });

  test('탭을 누르면 다음 화면을 받기 전이라도 바로 그 탭이 활성으로 바뀐다', async ({
    authedPage,
  }) => {
    await authedPage.goto('/inner/cashbook');
    await expect(tab(authedPage, 'dashboard')).toHaveAttribute('aria-current', 'page');

    // 화면 응답을 붙잡아 느린 네트워크를 흉내 낸다
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await authedPage.route(/\/inner\/cashbook\/history/, async (route) => {
      await held;
      await route.continue();
    });

    await tab(authedPage, 'history').click();
    await expect(tab(authedPage, 'history')).toHaveAttribute('aria-current', 'page');
    await expect(tab(authedPage, 'dashboard')).not.toHaveAttribute('aria-current', 'page');

    release();
    await authedPage.waitForURL(PATHS.history, { timeout: 60000 });
    // 브라우저 뒤로가기로 돌아오면 눌렀던 탭이 남지 않는다
    await authedPage.goBack();
    await authedPage.waitForURL(PATHS.dashboard);
    await expect(tab(authedPage, 'dashboard')).toHaveAttribute('aria-current', 'page');
    await expect(tab(authedPage, 'history')).not.toHaveAttribute('aria-current', 'page');
  });

  test('탭 화면에는 ☰와 뒤로가기가 없고 프로필 메뉴에 공지사항과 의견 보내기가 있다', async ({
    authedPage,
  }) => {
    for (const path of ['/inner/cashbook', '/inner/cashbook/history', '/inner/cashbook/cashflow']) {
      await authedPage.goto(path);
      await expect(authedPage.getByTestId('cashbook-tab-bar')).toBeVisible();
      await expect(authedPage.getByTestId('profile-menu-trigger')).toBeVisible();
      await expect(authedPage.getByTestId('sidebar-trigger')).toHaveCount(0);
      await expect(authedPage.getByTestId('header-back')).toHaveCount(0);
    }

    await authedPage.getByTestId('profile-menu-trigger').click();
    await expect(authedPage.getByTestId('menu-announcements')).toBeVisible();
    await expect(authedPage.getByTestId('menu-feedback')).toBeVisible();
  });

  test('하위 화면에는 탭이 없다', async ({ authedPage }) => {
    // 탭이 뜨는 화면에서 시작해, 아예 없어서 통과하는 일을 막는다
    await authedPage.goto('/inner/cashbook');
    await expect(authedPage.getByTestId('cashbook-tab-bar')).toBeVisible();

    for (const [path, ready] of [
      ['/inner/cashbook/assistant', 'assistant-page'],
      ['/inner/cashbook/settings', 'header-back'],
      ['/inner/cashbook/analysis', 'category-analysis-back'],
      ['/inner/cashbook/history/weekly/notifications', 'header-back'],
    ]) {
      await authedPage.goto(path);
      await expect(authedPage.getByTestId(ready)).toBeVisible();
      await expect(authedPage.getByTestId('cashbook-tab-bar')).toHaveCount(0);
    }
  });

  test('다른 탭 두 개를 거쳐도 뒤로가기 한 번에 대시보드로 돌아온다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook');
    await openTab(authedPage, 'history');
    await openTab(authedPage, 'cashflow');
    await authedPage.goBack();
    await expect(authedPage).toHaveURL(PATHS.dashboard);
    await expect(authedPage.getByTestId('dashboard-header')).toBeVisible();
  });

  test('탭으로 대시보드에 돌아와도 대시보드가 기록에 두 번 쌓이지 않는다', async ({
    authedPage,
  }) => {
    await authedPage.goto('/inner/cashbook');
    const start = await authedPage.evaluate(() => window.history.length);
    await openTab(authedPage, 'history');
    await openTab(authedPage, 'cashflow');
    // 하위 화면에 다녀온 뒤에도 바로 앞이 대시보드인 것을 안다
    await authedPage.getByTestId('profile-menu-trigger').click();
    await authedPage.getByTestId('menu-settings').click();
    await authedPage.waitForURL(/\/settings$/, { timeout: 60000 });
    await authedPage.goBack();
    await authedPage.waitForURL(PATHS.cashflow);
    await openTab(authedPage, 'dashboard');
    await openTab(authedPage, 'history');
    // 대시보드 → 다른 탭 하나. 몇 번을 오가도 한 칸만 는다
    expect(await authedPage.evaluate(() => window.history.length)).toBe(start + 1);
  });

  test('내역에서 고른 달이 다른 탭에 다녀와도 유지된다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook');
    await openTab(authedPage, 'history');
    const label = authedPage.getByTestId('cashbook-period-label');
    const thisMonth = await label.innerText();
    await authedPage.getByTestId('cashbook-prev-month').click();
    await expect(label).not.toHaveText(thisMonth);
    const picked = await label.innerText();

    await openTab(authedPage, 'cashflow');
    await openTab(authedPage, 'history');
    await expect(label).toHaveText(picked);
  });

  test('내역의 필터는 탭으로 돌아왔을 때만 되살아난다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook');
    await openTab(authedPage, 'history');
    const label = authedPage.getByTestId('cashbook-period-label');
    const thisMonth = await label.innerText();
    await authedPage.getByTestId('cashbook-prev-month').click();
    await expect(label).not.toHaveText(thisMonth);
    await openTab(authedPage, 'dashboard');

    // "내역 보기" 같은 링크 이동은 방금 적은 내역이 보이도록 이번 달로 연다
    await authedPage.evaluate(() => (window as any).next.router.push('/inner/cashbook/history'));
    await authedPage.waitForURL(PATHS.history);
    await expect(label).toHaveText(thisMonth);
  });

  test('현금흐름에서 아래로 스크롤하면 말랑이 버튼 문구가 접히고, 탭과 겹치지 않는다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await page.setViewportSize({ width: 390, height: 844 });
    const now = new Date();
    for (let i = 1; i <= 12; i++) {
      await seedPrediction(coupleId, uid, {
        type: 'expense',
        amount: 10000 * i,
        description: `계획 ${i}`,
        date: new Date(now.getFullYear(), now.getMonth(), now.getDate() + i * 5, 12).toISOString(),
      });
    }
    await page.goto('/inner/cashbook/cashflow');
    await expect(page.getByTestId('forecast-item')).toHaveCount(12);

    const fab = page.getByTestId('forecast-ask-assistant');
    const width = async () => (await fab.boundingBox())!.width;
    const bar = (await page.getByTestId('cashbook-tab-bar').boundingBox())!;
    const box = (await fab.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    expect(box.width).toBeGreaterThan(150);

    await page.mouse.move(195, 400);
    await page.mouse.wheel(0, 500);
    await expect.poll(width).toBeLessThan(60);
    await expect(fab).toHaveAccessibleName('말랑이에게 계획 말하기');
    await page.mouse.wheel(0, -200);
    await expect.poll(width).toBeGreaterThan(150);
  });
});
