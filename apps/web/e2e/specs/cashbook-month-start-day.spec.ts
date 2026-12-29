import { expect, type Page } from '@playwright/test';
import { signInAsPartner, test } from '../fixtures/auth.fixture';
import {
  seedAnnualPlan,
  seedAnnualPlanItem,
  seedCashbookCategory,
  seedCashbookEntry,
  seedDefaultCategories,
  setCoupleMonthStart,
} from '../helpers/emulator';
import { openDashboardNotices } from '../helpers/dashboard';
import { BudgetAlertPage } from '../page-objects/BudgetAlertPage';
import { CashbookPage } from '../page-objects/CashbookPage';
import { DashboardPage } from '../page-objects/DashboardPage';
import { MonthStartSettingPage } from '../page-objects/MonthStartSettingPage';

// 한 달 시작일(월급일 기준 기간). 명세: docs/pages/inner/cashbook-month-start-day.md
//
// 25일 시작 + 쉬는 날 보정이면 2026-12-25(성탄절)가 24일로 당겨져, 12월 29일은
// "2027년 1월"(2026-12-24 ~ 2027-01-24)에 든다. 달과 해가 모두 달력과 달라지는 날이라 이 날로 고정한다.
const NOW = '2026-12-29T12:00:00+09:00';
const PAYDAY = { day: 25, shiftToBusinessDay: true };

/** 앱이 저장하는 것과 같은 한국 시간 자정 */
const at = (key: string) => new Date(`${key}T00:00:00+09:00`).toISOString();

const freezeToday = (page: Page) => page.clock.setFixedTime(new Date(NOW));

function seedExpense(
  coupleId: string,
  uid: string,
  date: string,
  amount: number,
  description: string
) {
  return seedCashbookEntry(coupleId, uid, {
    type: 'expense',
    amount,
    category: '식비',
    description,
    date: at(date),
  });
}

/** 기간 경계 양쪽의 지출: 12월 기간(11.25~12.23)에 1만+2만, 1월 기간(12.24~1.24)에 4만+8만 */
async function seedAroundBoundary(coupleId: string, uid: string) {
  await seedDefaultCategories(coupleId);
  await seedExpense(coupleId, uid, '2026-11-25', 10_000, '십일월이십오일');
  await seedExpense(coupleId, uid, '2026-12-23', 20_000, '월급전날');
  await seedExpense(coupleId, uid, '2026-12-24', 40_000, '월급날');
  await seedExpense(coupleId, uid, '2026-12-28', 80_000, '월급뒤');
}

test.describe('한 달 시작일', () => {
  test.use({ timezoneId: 'Asia/Seoul' });

  test('설정하지 않으면 지금처럼 1일~말일이고 날짜 범위를 보여 주지 않는다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedAroundBoundary(coupleId, uid);
    await freezeToday(page);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();
    await expect(dashboard.periodNavLabel).toHaveText('2026년 12월');
    await expect(dashboard.meterExpense).toHaveText('140,000원');
    await expect(dashboard.periodNavRange).toHaveCount(0);

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await expect(cashbook.yearLabel).toHaveText('2026년');
    await expect(cashbook.periodLabel).toHaveText('12월');
    await expect(cashbook.periodRange).toHaveCount(0);
    await cashbook.openCalendar();
    await expect(cashbook.calendarDay('2026-12-01')).toBeVisible();
    await expect(cashbook.calendarDay('2026-12-31')).toBeVisible();
    await expect(cashbook.calendarDay('2026-11-30')).toHaveCount(0);
  });

  test('저장한 시작일이 새로고침 뒤에도 남고 짝꿍에게도 적용된다', async ({
    authedContext,
    browser,
  }) => {
    const { page } = authedContext;
    await freezeToday(page);

    const settings = new MonthStartSettingPage(page);
    await settings.goto();
    await expect(settings.row).toContainText('매월 1일');
    await settings.row.click();
    await settings.selectDay('25일');
    await settings.shiftSwitch.click();
    await settings.save();

    await expect(settings.sheet).toHaveCount(0);
    await expect(settings.row).toContainText('매월 25일 · 쉬는 날 보정');
    await page.reload();
    await expect(settings.row).toContainText('매월 25일 · 쉬는 날 보정');

    const partnerContext = await browser.newContext();
    const partnerPage = await partnerContext.newPage();
    await freezeToday(partnerPage);
    await signInAsPartner(partnerPage);
    const partnerDashboard = new DashboardPage(partnerPage);
    await expect(partnerDashboard.periodNavLabel).toHaveText('2027년 1월');
    await expect(partnerDashboard.periodNavRange).toHaveText('12.24 ~ 1.24');
    await partnerContext.close();
  });

  test('시트에서 고르는 대로 지금 기간 미리보기가 바뀐다', async ({ authedContext }) => {
    const { page } = authedContext;
    await freezeToday(page);

    const settings = new MonthStartSettingPage(page);
    await settings.goto();
    await settings.row.click();
    await expect(settings.preview).toContainText('12월 1일 (화) ~ 12월 31일 (목)');

    await settings.selectDay('25일');
    await expect(settings.preview).toContainText('1월');
    await expect(settings.preview).toContainText('12월 25일 (금) ~ 1월 24일 (일)');

    await settings.shiftSwitch.click();
    await expect(settings.preview).toContainText('12월 24일 (목) ~ 1월 24일 (일)');

    await settings.selectDay('말일');
    await expect(settings.preview).toContainText('11월 30일 (월) ~ 12월 30일 (수)');
  });

  test('대시보드가 오늘이 든 기간으로 열리고 경계의 내역을 나눈다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedAroundBoundary(coupleId, uid);
    await setCoupleMonthStart(coupleId, PAYDAY);
    await freezeToday(page);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();
    await expect(dashboard.periodNavLabel).toHaveText('2027년 1월');
    await expect(dashboard.periodNavRange).toHaveText('12.24 ~ 1.24');
    // 12월 24일(4만)은 들고 23일(2만)은 빠진다
    await expect(dashboard.meterExpense).toHaveText('120,000원');
    await expect(dashboard.periodNextButton).toBeDisabled();

    // 월 선택 시트도 현재 기간(내년 1월)까지만 고를 수 있다
    await dashboard.periodNavLabel.click();
    await expect(dashboard.periodPickerTitle).toContainText('2027');
    await expect(dashboard.periodPickerMonth(1)).toBeEnabled();
    await expect(dashboard.periodPickerMonth(2)).toBeDisabled();
  });

  test('대시보드 합계에서 연 내역이 같은 기간·같은 합계이고, 돌아와도 기간이 남는다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedAroundBoundary(coupleId, uid);
    await setCoupleMonthStart(coupleId, PAYDAY);
    await freezeToday(page);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();
    // 이 기기는 로그인 때의 옛 규칙(1일)으로 먼저 그린다. 새 규칙이 도착해 다시 그린 뒤에 누른다
    await expect(dashboard.periodNavRange).toHaveText('12.24 ~ 1.24');
    await dashboard.periodPrevButton.click();
    await expect(dashboard.periodNavRange).toHaveText('11.25 ~ 12.23');
    await dashboard.groupTabExpense.click();
    await expect(dashboard.totalAmount).toContainText('30,000원');
    await page.reload();
    await expect(dashboard.periodNavRange).toHaveText('11.25 ~ 12.23');

    await dashboard.totalAmount.click();
    const cashbook = new CashbookPage(page);
    await expect(cashbook.periodLabel).toHaveText('12월');
    await expect(cashbook.periodRange).toHaveText('11.25 ~ 12.23');
    await expect(cashbook.monthlySummary).toContainText('30,000원');
    await expect(page.getByText('월급전날')).toBeVisible();
    await expect(page.getByText('월급날', { exact: true })).toHaveCount(0);

    await page.goBack();
    await expect(dashboard.periodNavLabel).toHaveText('2026년 12월');
    await expect(dashboard.periodNavRange).toHaveText('11.25 ~ 12.23');

    // 현재 기간도 내역까지 이어진다 — 이름이 다음 해라 "미래"로 버려지기 쉽다
    await dashboard.periodNextButton.click();
    await expect(dashboard.totalAmount).toContainText('120,000원');
    await dashboard.totalAmount.click();
    await expect(cashbook.yearLabel).toHaveText('2027년');
    await expect(cashbook.periodRange).toHaveText('12.24 ~ 1.24');
    await expect(cashbook.monthlySummary).toContainText('120,000원');
  });

  test('내역에서 이전 달로 가면 달력도 그 기간만큼 그려진다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedAroundBoundary(coupleId, uid);
    await setCoupleMonthStart(coupleId, PAYDAY);
    await freezeToday(page);

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await expect(cashbook.yearLabel).toHaveText('2027년');
    await expect(cashbook.nextMonthButton).toBeDisabled();

    await cashbook.prevMonthButton.click();
    await expect(cashbook.yearLabel).toHaveText('2026년');
    await expect(cashbook.periodLabel).toHaveText('12월');
    await expect(cashbook.periodRange).toHaveText('11.25 ~ 12.23');

    await cashbook.openCalendar();
    await expect(cashbook.calendarDay('2026-11-24')).toHaveCount(0);
    await expect(cashbook.calendarDay('2026-11-25')).toContainText('11/25');
    await expect(cashbook.calendarDay('2026-12-01')).toContainText('12/1');
    await expect(cashbook.calendarDayExpense('2026-12-23')).toBeVisible();
    await expect(cashbook.calendarDay('2026-12-24')).toHaveCount(0);
  });

  test('날짜 딥링크가 그 날이 든 기간을 열고 그 날을 선택한다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedAroundBoundary(coupleId, uid);
    await setCoupleMonthStart(coupleId, PAYDAY);
    await freezeToday(page);

    // 이 기기는 아직 새 시작일을 모른다(로그인 때는 설정 전) — 첫 화면에서 바로 맞아야 한다
    await page.goto('/inner/cashbook/history?date=2026-12-26');
    const cashbook = new CashbookPage(page);
    await expect(cashbook.periodRange).toHaveText('12.24 ~ 1.24');
    await expect(cashbook.calendarDay('2026-12-26')).toHaveAttribute('aria-pressed', 'true');

    await page.goto('/inner/cashbook/history?date=2026-12-10');
    await expect(cashbook.periodRange).toHaveText('11.25 ~ 12.23');
    await expect(cashbook.calendarDay('2026-12-10')).toHaveAttribute('aria-pressed', 'true');
  });

  test('기간 밖(같은 달력 달)에 이미 적은 고정지출은 예상으로 다시 뜨지 않는다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    for (const name of ['월세테스트', '통신비테스트']) {
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'fixed_expense',
        name,
        icon: 'house',
        recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 30, expectedAmount: 500_000 },
      });
    }
    // 월세는 12월 3일에 이미 냈다. 보고 있는 기간(12.24~)의 밖이다.
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 500_000,
      category: '월세테스트',
      date: at('2026-12-03'),
    });
    await setCoupleMonthStart(coupleId, PAYDAY);
    await freezeToday(page);

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await expect(cashbook.periodRange).toHaveText('12.24 ~ 1.24');
    const prompts = page.getByTestId('prediction-prompt-box');
    await expect(prompts.filter({ hasText: '통신비테스트' })).toHaveCount(1);
    await expect(prompts.filter({ hasText: '월세테스트' })).toHaveCount(0);
  });

  test('예산 초과 배너가 현재 기간의 지출과 그 이름 달의 예산으로 계산된다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    const categoryId = await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'variable_common',
      name: '식비',
      icon: 'bowl_food',
    });
    // 2027년 플랜의 1월만 10만원. 12월 24·26일 지출이 1월 예산에서 나간다.
    const planId = await seedAnnualPlan(coupleId, 2027, uid);
    await seedAnnualPlanItem(coupleId, planId, {
      categoryId,
      group: 'expense',
      subGroup: 'variable_common',
      monthlyAmounts: [100_000, ...Array<number>(11).fill(10_000_000)],
    });
    await seedExpense(coupleId, uid, '2026-12-24', 60_000, '월급날');
    await seedExpense(coupleId, uid, '2026-12-26', 50_000, '주말');
    await setCoupleMonthStart(coupleId, PAYDAY);
    await freezeToday(page);

    const alert = new BudgetAlertPage(page);
    await alert.gotoMain();
    await expect(alert.banner()).toContainText('넘었어요');
  });

  test('현재 기간이 내년 1월이면 예산 권유와 위저드가 모두 내년 예산을 연다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    // 올해 예산이 있어도 지금 필요한 건 내년 예산이다
    await seedAnnualPlan(coupleId, 2026, uid);
    await setCoupleMonthStart(coupleId, PAYDAY);
    await freezeToday(page);

    await page.goto('/inner/cashbook');
    await openDashboardNotices(page);
    await expect(page.getByTestId('annual-plan-prompt')).toContainText('2027년');
    await page.getByTestId('annual-plan-prompt-start').click();
    await expect(page.getByTestId('wizard-intro')).toContainText('2027년 예산');
  });
});
