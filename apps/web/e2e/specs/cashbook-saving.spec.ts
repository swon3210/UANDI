import { expect } from '@playwright/test';
import dayjs from 'dayjs';
import { test } from '../fixtures/auth.fixture';
import {
  seedAnnualPlan,
  seedAnnualPlanItem,
  seedCashbookCategory,
  seedCashbookEntry,
  seedDefaultCategories,
} from '../helpers/emulator';
import { AssistantPage } from '../page-objects/AssistantPage';
import { BudgetAlertPage } from '../page-objects/BudgetAlertPage';
import { CashbookCategoriesPage } from '../page-objects/CashbookCategoriesPage';
import { CashbookPage } from '../page-objects/CashbookPage';
import { DashboardPage } from '../page-objects/DashboardPage';
import { ForecastPage } from '../page-objects/ForecastPage';

// 저축·투자를 지출 합계와 나누기. 명세: docs/pages/inner/cashbook-saving.md

type Row = {
  type: 'income' | 'expense';
  category: string;
  amount: number;
  description?: string;
  date?: string;
};

async function seedEntries(coupleId: string, uid: string, rows: Row[]) {
  for (const row of rows) {
    await seedCashbookEntry(coupleId, uid, { date: dayjs().toISOString(), ...row });
  }
}

/** 기본 카테고리 + 저축·투자 구분의 '적금' */
async function seedCategoriesWithSaving(coupleId: string) {
  await seedDefaultCategories(coupleId);
  await seedCashbookCategory(coupleId, {
    group: 'expense',
    subGroup: 'saving',
    name: '적금',
    icon: 'piggy_bank',
  });
}

const SALARY: Row = { type: 'income', category: '정기급여', amount: 5_000_000 };
const FOOD: Row = {
  type: 'expense',
  category: '식비',
  amount: 2_500_000,
  description: '이번달 장보기',
};
const SAVING: Row = {
  type: 'expense',
  category: '적금',
  amount: 1_500_000,
  description: '이번달 적금 납입',
};

test.describe('저축·투자 — 대시보드', () => {
  test('게이지가 지출과 모은 돈을 나누고, 남은 금액은 둘 다 뺀 값이다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCategoriesWithSaving(coupleId);
    await seedEntries(coupleId, uid, [SALARY, FOOD, SAVING]);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();

    await expect(dashboard.meterPercent).toHaveText('50%');
    await expect(dashboard.meterExpense).toHaveText('2,500,000원');
    await expect(dashboard.meterSaving).toContainText('모은 돈');
    await expect(dashboard.meterSaving).toContainText('1,500,000원');
    await expect(dashboard.meterStatus).toContainText('남은 금액');
    await expect(dashboard.meterStatus).toContainText('1,000,000원');
  });

  test('모은 돈까지 합쳐야 수입을 넘으면 경고 없이 마이너스로 보여준다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCategoriesWithSaving(coupleId);
    await seedEntries(coupleId, uid, [SALARY, FOOD, { ...SAVING, amount: 3_000_000 }]);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();

    await expect(dashboard.meterPercent).toHaveText('50%');
    await expect(dashboard.meterStatus).toContainText('남은 금액 -500,000원');
    await expect(dashboard.meterStatus).not.toContainText('🚨');
  });

  test('모은 돈만 있으면 지출 합계는 0원이다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCategoriesWithSaving(coupleId);
    await seedEntries(coupleId, uid, [SAVING]);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();

    await expect(page.getByTestId('meter-expense-only')).toBeVisible();
    await expect(dashboard.meterExpense).toHaveText('0원');
    await expect(dashboard.meterSaving).toContainText('1,500,000원');
  });

  test('모은 돈을 누르면 저축·투자 내역만 열린다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCategoriesWithSaving(coupleId);
    await seedEntries(coupleId, uid, [SALARY, FOOD, SAVING]);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();
    await dashboard.meterSaving.click();
    await page.waitForURL(/\/inner\/cashbook\/history/);

    await expect(page.getByText('이번달 적금 납입')).toBeVisible();
    await expect(page.getByText('이번달 장보기')).toHaveCount(0);
  });

  test('지출 탭은 저축·투자를 빼고, 합계를 누르면 지출 내역만 열린다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCategoriesWithSaving(coupleId);
    await seedEntries(coupleId, uid, [
      SALARY,
      FOOD,
      SAVING,
      { type: 'expense', category: '월세', amount: 800_000 },
    ]);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();
    await dashboard.groupTabExpense.click();

    await expect(dashboard.totalAmount).toContainText('3,300,000');
    await expect(dashboard.periodCompare).not.toContainText('4,800,000');

    await dashboard.subGroupTab('변동 지출').click();
    await expect(dashboard.totalAmount).toContainText('2,500,000');
    await expect(dashboard.categoryDonut).toContainText('식비');
    await expect(dashboard.categoryDonut).not.toContainText('적금');

    await dashboard.subGroupTab('전체 지출').click();
    await dashboard.totalAmount.click();
    await page.waitForURL(/\/inner\/cashbook\/history/);
    await expect(page.getByText('이번달 장보기')).toBeVisible();
    await expect(page.getByText('이번달 적금 납입')).toHaveCount(0);
  });
});

test.describe('저축·투자 — 카테고리 구분', () => {
  test('고정 지출이던 카테고리를 저축·투자로 바꾸면 지난달 내역까지 지출에서 빠진다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '적금',
      icon: 'piggy_bank',
      sortOrder: 9,
    });
    const lastMonth = dayjs().subtract(1, 'month').startOf('month').add(12, 'hour').toISOString();
    await seedEntries(coupleId, uid, [
      { ...SALARY, date: lastMonth },
      { ...FOOD, date: lastMonth },
      { ...SAVING, date: lastMonth },
    ]);

    const categories = new CashbookCategoriesPage(page);
    await categories.goto();
    await categories.selectTab('지출');
    await categories.openEdit('적금');
    await categories.sheet.getByText('저축·투자', { exact: true }).click();
    await categories.saveButton.click();
    await expect(categories.sheet).toBeHidden();
    await expect(categories.sectionHeader('saving')).toBeVisible();

    const dashboard = new DashboardPage(page);
    await dashboard.goto();
    await dashboard.periodPrevButton.click();
    await expect(dashboard.meterExpense).toHaveText('2,500,000원');
    await expect(dashboard.meterSaving).toContainText('1,500,000원');
  });

  test('부모의 구분을 바꾸면 하위 카테고리 내역도 모은 돈으로 옮겨진다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const parentId = await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '모으기',
      icon: 'piggy_bank',
      sortOrder: 9,
    });
    await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '청약',
      icon: 'house',
      parentCategoryId: parentId,
    });
    await seedEntries(coupleId, uid, [
      SALARY,
      FOOD,
      { type: 'expense', category: '청약', amount: 250_000 },
    ]);

    const categories = new CashbookCategoriesPage(page);
    await categories.goto();
    await categories.selectTab('지출');
    await categories.openEdit('모으기');
    await categories.sheet.getByText('저축·투자', { exact: true }).click();
    await categories.saveButton.click();
    await expect(categories.sheet).toBeHidden();

    const dashboard = new DashboardPage(page);
    await dashboard.goto();
    await expect(dashboard.meterExpense).toHaveText('2,500,000원');
    await expect(dashboard.meterSaving).toContainText('250,000원');
  });

  test('말랑이에게 말해 하위 카테고리와 함께 저축·투자로 옮길 수 있다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const parentId = await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '모으기',
      icon: 'piggy_bank',
      sortOrder: 9,
    });
    await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '청약',
      icon: 'house',
      parentCategoryId: parentId,
    });
    await seedEntries(coupleId, uid, [
      SALARY,
      FOOD,
      { type: 'expense', category: '청약', amount: 250_000 },
    ]);

    const assistant = new AssistantPage(page);
    await assistant.goto();

    // 하위 카테고리는 상위의 구분을 따르므로 따로 옮길 수 없다
    await assistant.send('청약을 저축으로 바꿔줘');
    await expect(assistant.lastAssistantMessage()).toContainText('상위 카테고리의 구분을 따라가요');
    await expect(page.getByTestId('category-proposal-card')).toHaveCount(0);

    await assistant.send('모으기를 저축으로 바꿔줘');
    const proposal = assistant.categoryProposal;
    await expect(proposal.getByTestId('category-change')).toHaveText('구분고정 지출저축·투자');
    const notes = proposal.getByTestId('category-update-notes');
    await expect(notes).toContainText('지난 내역도 지출 합계에서 빠져요');
    await expect(notes).toContainText('하위 카테고리 청약도 함께 바뀌어요');
    await assistant.confirmIn(proposal).click();
    await expect(proposal).toHaveAttribute('data-status', 'done');

    const dashboard = new DashboardPage(page);
    await dashboard.goto();
    await expect(dashboard.meterExpense).toHaveText('2,500,000원');
    await expect(dashboard.meterSaving).toContainText('250,000원');
  });

  test('저축·투자 카테고리에도 정기 발생을 설정할 수 있다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedCategoriesWithSaving(coupleId);

    const categories = new CashbookCategoriesPage(page);
    await categories.goto();
    await categories.selectTab('지출');
    await categories.openEdit('적금');
    await categories.recurrenceSwitch.click();
    await categories.recurrenceKind('dayOfMonth').click();
    await categories.recurrenceDayInput.fill('25');
    await categories.recurrenceAmountInput.fill('500000');
    await categories.saveButton.click();

    await expect(categories.recurrenceBadge('적금')).toContainText('매월 25일');
  });
});

test.describe('저축·투자 — 내역', () => {
  test('요약과 필터 결과가 지출과 모은 돈을 나눠 보여준다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCategoriesWithSaving(coupleId);
    await seedEntries(coupleId, uid, [SALARY, FOOD, SAVING]);

    const cashbook = new CashbookPage(page);
    await cashbook.goto();

    await expect(cashbook.monthlySummary).toContainText('-2,500,000원');
    await expect(page.getByTestId('summary-saving')).toContainText('모은 돈');
    await expect(page.getByTestId('summary-saving')).toContainText('-1,500,000원');
    await expect(cashbook.monthlySummary).toContainText('남은 금액');
    await expect(cashbook.monthlySummary).toContainText('1,000,000원');

    const savingCard = page.locator('[data-testid^="entry-card-"]', {
      hasText: '이번달 적금 납입',
    });
    await expect(savingCard.getByText('-1,500,000원')).toHaveClass(/text-saving/);

    await cashbook.openFilter();
    await cashbook.typeFilter('expense').click();
    await cashbook.applyFilter();
    await expect(cashbook.filterResultSummary).toContainText('2,500,000');
    await expect(cashbook.filterResultSummary).toContainText('1,500,000');
    await expect(cashbook.filterResultSummary).not.toContainText('4,000,000');
  });

  test('달력 칸이 지출과 모은 돈을 나눠 보여준다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCategoriesWithSaving(coupleId);
    await seedEntries(coupleId, uid, [
      { ...FOOD, amount: 45_000 },
      { ...SAVING, amount: 500_000 },
    ]);

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.openCalendar();

    const today = dayjs().format('YYYY-MM-DD');
    await expect(cashbook.calendarDayExpense(today)).toHaveText('4.5만');
    await expect(cashbook.calendarDaySaving(today)).toHaveText('50만');
  });
});

test.describe('저축·투자 — 현금흐름과 예산', () => {
  test('저축·투자의 정기 발생은 현금흐름에서 나갈 돈으로 잡힌다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'saving',
      name: '적금',
      icon: 'piggy_bank',
      recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 28, expectedAmount: 500_000 },
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();

    const saving = forecast.itemsOf('recurrence').first();
    await expect(saving).toContainText('적금');
    await expect(saving).toContainText('-500,000원');
  });

  test('저축·투자가 예산을 넘어도 예산 경고가 뜨지 않는다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    const categoryId = await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'saving',
      name: '적금',
      icon: 'piggy_bank',
    });
    const planId = await seedAnnualPlan(coupleId, dayjs().year(), uid);
    // 예산 항목에 복사된 구분은 옛 값이다 — 카테고리의 현재 구분으로 판정해야 한다
    await seedAnnualPlanItem(coupleId, planId, {
      categoryId,
      group: 'expense',
      subGroup: 'fixed_expense',
      monthlyAmounts: Array(12).fill(500_000),
    });
    await seedEntries(coupleId, uid, [SAVING]);

    const alert = new BudgetAlertPage(page);
    await alert.gotoMain();

    // 내역까지 그려진 뒤에 확인해야 "아직 안 뜬 것"과 구분된다
    await expect(page.getByText('이번달 적금 납입')).toBeVisible();
    await expect(page.getByTestId('summary-saving')).toBeVisible();
    await expect(alert.banner()).toHaveCount(0);
  });
});
