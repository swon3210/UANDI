import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { openDashboardNotices } from '../helpers/dashboard';
import {
  listAnnualPlans,
  seedAnnualPlan,
  seedAnnualPlanRevision,
  seedDefaultCategories,
} from '../helpers/emulator';

/**
 * 가계부 상단 분류 탭(대시보드/내역/현금흐름/목표) 제거 후의 진입 경로.
 * - 대시보드 헤더의 "내역" → 내역
 * - 내역의 "현금흐름 보기" → 현금흐름
 * - 가계부 설정 → 예산 → 목표
 */
test.describe('가계부 진입 경로 (상단 탭 없음)', () => {
  test('대시보드에 상단 분류 탭이 없다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook');
    await expect(authedPage.getByTestId('dashboard-header')).toBeVisible();
    await expect(authedPage.getByTestId('cashbook-tabs')).toHaveCount(0);
  });

  test('좌우 버튼 폭이 달라도 대시보드 제목은 헤더 정중앙에 있다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook');
    const header = authedPage.getByTestId('dashboard-header');
    const title = header.getByText('대시보드', { exact: true });
    const headerBox = await header.boundingBox();
    const titleBox = await title.boundingBox();
    if (!headerBox || !titleBox) throw new Error('헤더/제목 위치를 읽지 못했다');
    const headerCenter = headerBox.x + headerBox.width / 2;
    const titleCenter = titleBox.x + titleBox.width / 2;
    expect(Math.abs(headerCenter - titleCenter)).toBeLessThan(2);
  });

  test('대시보드 헤더의 내역 버튼으로 내역에 진입한다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook');
    await authedPage.getByTestId('dashboard-history-link').click();
    await authedPage.waitForURL(/\/inner\/cashbook\/history$/, { timeout: 60000 });
    await expect(authedPage.getByTestId('cashbook-tabs')).toHaveCount(0);
  });

  test('내역 페이지는 제목이 내역이고 사이드바 토글 대신 뒤로가기로 대시보드에 돌아간다', async ({
    authedPage,
  }) => {
    await authedPage.goto('/inner/cashbook');
    await authedPage.getByTestId('dashboard-history-link').click();
    await authedPage.waitForURL(/\/inner\/cashbook\/history$/, { timeout: 60000 });

    const header = authedPage.getByTestId('cashbook-header');
    await expect(header).toContainText('내역');
    await expect(header).not.toContainText('가계부');
    await expect(authedPage.getByTestId('sidebar-trigger')).toHaveCount(0);

    await authedPage.getByTestId('header-back').click();
    await authedPage.waitForURL(/\/inner\/cashbook$/, { timeout: 60000 });
    await expect(authedPage.getByTestId('dashboard-header')).toBeVisible();
  });

  test('하위 페이지에 직접 진입해도 뒤로가기는 앱 안의 부모 페이지로 간다', async ({
    authedPage,
  }) => {
    // 딥링크처럼 배경 꾸미기에 바로 진입(전체 로드) → 가계부 설정 → 대시보드로 거슬러 올라간다
    await authedPage.goto('/inner/cashbook/settings/background');
    await authedPage.getByTestId('header-back').click();
    await authedPage.waitForURL(/\/inner\/cashbook\/settings$/, { timeout: 60000 });
    await authedPage.getByTestId('header-back').click();
    await authedPage.waitForURL(/\/inner\/cashbook$/, { timeout: 60000 });
    await expect(authedPage.getByTestId('dashboard-header')).toBeVisible();
  });

  test('시트를 버튼으로 닫은 뒤에도 뒤로가기 한 번에 이전 페이지로 간다', async ({
    authedPage,
  }) => {
    await authedPage.goto('/inner/cashbook');
    await authedPage.getByTestId('dashboard-history-link').click();
    await authedPage.waitForURL(/\/inner\/cashbook\/history$/, { timeout: 60000 });

    // 필터 시트를 열었다가 뒤로가기가 아닌 방법(Esc = 닫기 버튼과 같은 경로)으로 닫는다
    await authedPage.getByTestId('cashbook-filter-trigger').click();
    await expect(authedPage.getByTestId('cashbook-filter-sheet')).toBeVisible();
    await authedPage.keyboard.press('Escape');
    await expect(authedPage.getByTestId('cashbook-filter-sheet')).not.toBeVisible();

    // 시트가 남긴 history 더미 때문에 첫 뒤로가기가 헛돌면 안 된다
    await authedPage.getByTestId('header-back').click();
    await authedPage.waitForURL(/\/inner\/cashbook$/, { timeout: 10000 });
    await expect(authedPage.getByTestId('dashboard-header')).toBeVisible();
  });

  test('좁은 화면에서도 예산 헤더의 제목과 우측 버튼이 겹치지 않는다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    const planId = await seedAnnualPlan(coupleId, new Date().getFullYear(), uid);
    await seedAnnualPlanRevision(coupleId, planId, uid);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/inner/cashbook/plan/annual?from=onboarding');

    const header = page.getByTestId('annual-plan-header');
    const home = page.getByTestId('annual-plan-home');
    await expect(home).toBeVisible();
    const titleBox = await header.locator('> span').boundingBox();
    const homeBox = await home.boundingBox();
    if (!titleBox || !homeBox) throw new Error('제목/홈 버튼 위치를 읽지 못했다');
    expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(homeBox.x);
  });

  test('말랑이에게 말하기 버튼은 대시보드에, 계획 말하기 버튼은 현금흐름에만 뜬다', async ({
    authedPage,
  }) => {
    await authedPage.goto('/inner/cashbook');
    await expect(authedPage.getByTestId('cashbook-fab')).toBeVisible();
    await expect(authedPage.getByTestId('forecast-ask-assistant')).toHaveCount(0);

    await authedPage.goto('/inner/cashbook/cashflow');
    await expect(authedPage.getByTestId('forecast-summary')).toBeVisible();
    await expect(authedPage.getByTestId('forecast-ask-assistant')).toBeVisible();
    await expect(authedPage.getByTestId('cashbook-fab')).toHaveCount(0);

    // 그 밖의 하위 화면에는 둘 다 없다
    await authedPage.goto('/inner/cashbook/analysis');
    await expect(authedPage.getByTestId('category-analysis-back')).toBeVisible();
    await expect(authedPage.getByTestId('forecast-ask-assistant')).toHaveCount(0);
    await expect(authedPage.getByTestId('cashbook-fab')).toHaveCount(0);
  });

  test('내역의 현금흐름 보기로 현금흐름에 진입한다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook/history');
    const link = authedPage.getByTestId('history-cashflow-link');
    await expect(link).toHaveText('현금흐름 보기');
    await link.click();
    await authedPage.waitForURL(/\/inner\/cashbook\/cashflow$/, { timeout: 60000 });
    await expect(authedPage.getByTestId('forecast-summary')).toBeVisible();
  });

  test('현금흐름에 바로 진입하면 뒤로가기는 대시보드로 간다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook/cashflow');
    await authedPage.getByTestId('header-back').click();
    await authedPage.waitForURL(/\/inner\/cashbook$/, { timeout: 60000 });
    await expect(authedPage.getByTestId('dashboard-header')).toBeVisible();
  });

  test('가계부 설정 → 예산로 목표 화면에 진입한다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedAnnualPlan(coupleId, new Date().getFullYear(), uid);

    await page.goto('/inner/cashbook/settings');
    await page.getByTestId('settings-link-annual-plan').click();
    await page.waitForURL(/\/inner\/cashbook\/plan\/annual/, { timeout: 60000 });
  });

  test('가계부 설정의 배경은 한 줄로 접혀 있고, 누르면 배경 꾸미기 화면으로 간다', async ({
    authedPage,
  }) => {
    await authedPage.goto('/inner/cashbook/settings');

    const row = authedPage.getByTestId('settings-link-background');
    await expect(row).toContainText('배경 꾸미기');
    await expect(row).toContainText('사진 없음');
    // 업로드 칸·투명도 슬라이더는 설정 화면에 펼쳐 두지 않는다
    await expect(authedPage.getByRole('slider')).toHaveCount(0);

    await row.click();
    await authedPage.waitForURL(/\/inner\/cashbook\/settings\/background$/, { timeout: 60000 });
    await expect(authedPage.getByTestId('background-settings-page')).toBeVisible();
    await expect(authedPage.getByRole('slider')).toBeVisible();
    // 풀스크린 화면이라 말랑이 버튼이 없다
    await expect(authedPage.getByTestId('cashbook-fab')).toHaveCount(0);

    await authedPage.getByTestId('header-back').click();
    await authedPage.waitForURL(/\/inner\/cashbook\/settings$/, { timeout: 60000 });
  });

  test('프로필 → 설정 → 가계부 설정에서 목표·카테고리·알림에 접근한다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook');
    await authedPage.getByTestId('profile-menu-trigger').click();
    await authedPage.getByTestId('menu-settings').click();
    await authedPage.waitForURL(/\/settings$/, { timeout: 60000 });
    await authedPage.getByTestId('settings-cashbook').click();
    await authedPage.waitForURL(/\/inner\/cashbook\/settings$/, { timeout: 60000 });
    await expect(authedPage.getByTestId('settings-link-annual-plan')).toBeVisible();
    await expect(authedPage.getByTestId('settings-link-categories')).toBeVisible();
    await expect(authedPage.getByTestId('settings-link-notifications')).toBeVisible();
  });
});

test.describe('올해 예산 권유 카드', () => {
  test('올해 목표가 없으면 대시보드에 권유 카드가 보이고, 시작하기로 위저드에 간다', async ({
    authedPage,
  }) => {
    await expect(authedPage.getByTestId('dashboard-header')).toBeVisible();
    // 위저드로 자동 이동하지 않는다
    await authedPage.waitForTimeout(2000);
    await expect(authedPage).toHaveURL(/\/inner\/cashbook$/);

    // 대시보드에는 한 줄만 보이고, 카드는 눌러야 시트로 열린다
    await expect(authedPage.getByTestId('dashboard-notice-strip')).toContainText(
      '올해 예산 세우기'
    );
    await expect(authedPage.getByTestId('annual-plan-prompt')).toHaveCount(0);
    await openDashboardNotices(authedPage);
    const card = authedPage.getByTestId('annual-plan-prompt');
    await expect(card).toBeVisible();
    await expect(card).toContainText('올해 예산 세우기');
    await authedPage.getByTestId('annual-plan-prompt-start').click();
    await authedPage.waitForURL(/\/inner\/cashbook\/plan\/annual\/wizard/);
  });

  test('카드를 닫으면 숨고, 새로고침해도 다시 뜨지 않는다', async ({ authedPage }) => {
    await openDashboardNotices(authedPage);
    const card = authedPage.getByTestId('annual-plan-prompt');
    await expect(card).toBeVisible();
    await authedPage.getByTestId('annual-plan-prompt-dismiss').click();
    await expect(card).toBeHidden();
    await expect(authedPage.getByText('올해 예산 세우기')).toHaveCount(0);

    await authedPage.goto('/inner/cashbook');
    await expect(authedPage.getByTestId('dashboard-header')).toBeVisible();
    await expect(authedPage.getByText('올해 예산 세우기')).toHaveCount(0);
  });

  test('플랜은 있는데 위저드를 끝내지 않았으면 이어서 세우기 카드가 보인다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedAnnualPlan(coupleId, new Date().getFullYear(), uid);
    await page.goto('/inner/cashbook');
    await expect(page.getByTestId('dashboard-header')).toBeVisible();
    await expect(page.getByTestId('dashboard-notice-strip')).toContainText('예산 이어서 세우기');
    await openDashboardNotices(page);
    const card = page.getByTestId('annual-plan-prompt');
    await expect(card).toBeVisible();
    await expect(card).toContainText('예산 이어서 세우기');
    await expect(page.getByTestId('annual-plan-prompt-resume')).toBeVisible();
  });

  test('올해 목표를 완성했으면(리비전 있음) 카드가 없다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    const planId = await seedAnnualPlan(coupleId, new Date().getFullYear(), uid);
    await seedAnnualPlanRevision(coupleId, planId, uid);
    await page.goto('/inner/cashbook');
    await expect(page.getByTestId('dashboard-header')).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page.getByText('올해 예산 세우기')).toHaveCount(0);
    await expect(page.getByText('예산 이어서 세우기')).toHaveCount(0);
  });

  test('위저드 인트로에서 X로 나가면 빈 플랜이 지워지고 대시보드로 돌아온다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await page.goto('/inner/cashbook/plan/annual/wizard?step=intro');
    await expect(page.getByRole('button', { name: '위저드 종료' })).toBeVisible();
    // 진입 즉시 플랜이 만들어진다
    await expect
      .poll(async () => (await listAnnualPlans(coupleId)).length, { timeout: 10000 })
      .toBe(1);

    await page.getByRole('button', { name: '위저드 종료' }).click();
    await page.waitForURL(/\/inner\/cashbook$/);
    await expect
      .poll(async () => (await listAnnualPlans(coupleId)).length, { timeout: 10000 })
      .toBe(0);
    // 플랜이 없으니 권유 카드가 다시 보인다
    await expect(page.getByTestId('dashboard-notice-strip')).toContainText('올해 예산 세우기');
  });
});
