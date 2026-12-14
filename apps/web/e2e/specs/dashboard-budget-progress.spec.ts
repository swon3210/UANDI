import { expect, type Page } from '@playwright/test';
import dayjs from 'dayjs';
import { test } from '../fixtures/auth.fixture';
import { DashboardPage } from '../page-objects/DashboardPage';
import { AnnualPlanItemsPage } from '../page-objects/AnnualPlanItemsPage';
import {
  seedAnnualPlan,
  seedAnnualPlanItem,
  seedCashbookCategory,
  seedCashbookEntry,
} from '../helpers/emulator';

type SeededCategory = {
  name: string;
  subGroup?: 'fixed_expense' | 'variable_common' | 'variable_personal';
  /** 월 예산. 생략하면 예산 항목을 만들지 않는다 */
  monthlyBudget?: number;
  parentCategoryId?: string;
};

/** 지출 카테고리와 (금액이 있으면) 그 달 예산 항목을 심는다. 돌려주는 값은 이름 → 카테고리 id */
async function seedBudget(
  coupleId: string,
  uid: string,
  categories: SeededCategory[],
  year = dayjs().year()
): Promise<Record<string, string>> {
  const planId = await seedAnnualPlan(coupleId, year, uid);
  const ids: Record<string, string> = {};
  for (const [index, category] of categories.entries()) {
    const subGroup = category.subGroup ?? 'variable_common';
    const id = await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup,
      name: category.name,
      icon: 'bowl_food',
      sortOrder: index,
      parentCategoryId: category.parentCategoryId ?? null,
    });
    ids[category.name] = id;
    if (category.monthlyBudget !== undefined) {
      await seedAnnualPlanItem(coupleId, planId, {
        categoryId: id,
        group: 'expense',
        subGroup,
        monthlyAmounts: Array(12).fill(category.monthlyBudget),
      });
    }
  }
  return ids;
}

/** 시드가 끝난 뒤 대시보드를 다시 열고 지출 탭으로 간다 */
async function openExpenseTab(page: Page): Promise<DashboardPage> {
  await page.reload();
  const dashboard = new DashboardPage(page);
  await expect(dashboard.header).toBeVisible({ timeout: 15000 });
  await dashboard.groupTabExpense.click();
  await expect(dashboard.totalAmount).toBeVisible();
  return dashboard;
}

test.describe('대시보드 예산 진행', () => {
  test.describe('노출 조건', () => {
    test('예산을 세우지 않았으면 지출 탭에 예산 진행이 보이지 않는다', async ({
      authedContext,
    }) => {
      const { page, uid, coupleId } = authedContext;
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '식비',
        icon: 'bowl_food',
      });
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 200_000,
        category: '식비',
      });

      const dashboard = await openExpenseTab(page);
      await expect(dashboard.categoryDonut).toBeVisible();
      await expect(dashboard.budgetProgress).toHaveCount(0);
    });

    test('예산 항목이 있어도 금액이 모두 0이면 보이지 않는다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedBudget(coupleId, uid, [{ name: '식비', monthlyBudget: 0 }]);
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 200_000,
        category: '식비',
      });

      const dashboard = await openExpenseTab(page);
      await expect(dashboard.categoryDonut).toBeVisible();
      await expect(dashboard.budgetProgress).toHaveCount(0);
    });

    test('전체 탭과 연간 탭에는 예산 진행이 없다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedBudget(coupleId, uid, [{ name: '식비', monthlyBudget: 600_000 }]);
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 200_000,
        category: '식비',
      });

      const dashboard = await openExpenseTab(page);
      await expect(dashboard.budgetProgress).toBeVisible();

      await dashboard.periodTabYearly.click();
      await expect(dashboard.totalAmount).toBeVisible();
      await expect(dashboard.budgetProgress).toHaveCount(0);

      await dashboard.periodTabMonthly.click();
      await dashboard.groupTabAll.click();
      // 수입 없이 지출만 있어 게이지 대신 지출 합계 요약이 보인다
      await expect(dashboard.meterExpense).toBeVisible();
      await expect(dashboard.budgetProgress).toHaveCount(0);
    });
  });

  test.describe('이번 달', () => {
    test('예산 합계와 남은 금액, 오늘 위치 눈금이 보인다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedBudget(coupleId, uid, [{ name: '식비', monthlyBudget: 600_000 }]);
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 200_000,
        category: '식비',
      });

      const dashboard = await openExpenseTab(page);
      await expect(dashboard.budgetProgressBudget).toContainText('60만원');
      await expect(dashboard.budgetProgressStatus).toHaveText('40만원 남음');
      await expect(dashboard.budgetProgressPace).toBeVisible();
      await expect(dashboard.budgetProgressBar).toHaveAttribute('aria-valuenow', '33');
      // 카테고리 줄은 바로 보이고, 3개 이하면 더보기가 없다
      await expect(dashboard.budgetProgressRow('식비')).toContainText('20만원 / 60만원');
      await expect(dashboard.budgetProgressToggle).toHaveCount(0);
    });

    test('예산을 넘기면 초과 금액을 알려준다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedBudget(coupleId, uid, [{ name: '식비', monthlyBudget: 600_000 }]);
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 650_000,
        category: '식비',
      });

      const dashboard = await openExpenseTab(page);
      await expect(dashboard.budgetProgressStatus).toHaveText('5만원 초과');
      // 남은 돈이 없으면 하루 쓸 수 있는 돈도 없다
      await expect(dashboard.budgetProgressDaily).toHaveCount(0);
    });

    test('예산이 없는 카테고리의 지출은 합계 바에 넣지 않고 따로 적는다', async ({
      authedContext,
    }) => {
      const { page, uid, coupleId } = authedContext;
      await seedBudget(coupleId, uid, [{ name: '식비', monthlyBudget: 600_000 }, { name: '쇼핑' }]);
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 200_000,
        category: '식비',
      });
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 100_000,
        category: '쇼핑',
      });

      const dashboard = await openExpenseTab(page);
      // 지출 합계는 전부(30만), 예산 진행은 식비만(20만 / 60만)
      await expect(dashboard.totalAmount).toContainText('300,000원');
      await expect(dashboard.budgetProgressStatus).toHaveText('40만원 남음');
      await expect(dashboard.budgetProgressUnbudgeted).toContainText('예산 없는 지출');
      await expect(dashboard.budgetProgressUnbudgeted).toContainText('10만원');
      await expect(dashboard.budgetProgressRow('식비')).toBeVisible();
      await expect(dashboard.budgetProgressRow('쇼핑')).toHaveCount(0);
    });

    test('하위 카테고리에 적은 지출은 상위 카테고리 예산에 합쳐진다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      const ids = await seedBudget(coupleId, uid, [{ name: '식비', monthlyBudget: 600_000 }]);
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '외식',
        icon: 'bowl_food',
        parentCategoryId: ids['식비'],
      });
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 300_000,
        category: '외식',
      });

      const dashboard = await openExpenseTab(page);
      await expect(dashboard.budgetProgressBudget).toContainText('60만원');
      await expect(dashboard.budgetProgressStatus).toHaveText('30만원 남음');
      // 외식 지출이 '예산 없는 지출'로 빠지지 않았다
      await expect(dashboard.budgetProgressRow('식비')).toContainText('30만원 / 60만원');
      await expect(dashboard.budgetProgressUnbudgeted).toHaveCount(0);
    });

    test('하루 쓸 수 있는 돈은 변동 지출 기준이고 고정 탭에는 없다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedBudget(coupleId, uid, [
        { name: '식비', monthlyBudget: 600_000 },
        { name: '월세', subGroup: 'fixed_expense', monthlyBudget: 1_000_000 },
      ]);
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 200_000,
        category: '식비',
      });

      const dashboard = await openExpenseTab(page);
      await expect(dashboard.budgetProgressBudget).toContainText('160만원');
      await expect(dashboard.budgetProgressDaily).toContainText('변동 지출 기준 하루 약');

      await dashboard.subGroupTab('고정 지출').click();
      await expect(dashboard.budgetProgressBudget).toContainText('100만원');
      await expect(dashboard.budgetProgressDaily).toHaveCount(0);

      await dashboard.subGroupTab('변동 지출').click();
      await expect(dashboard.budgetProgressBudget).toContainText('60만원');
      await expect(dashboard.budgetProgressDaily).toBeVisible();
    });

    test('소진율이 높은 카테고리 3개가 먼저 보이고, 더보기로 나머지를 편다', async ({
      authedContext,
    }) => {
      const { page, uid, coupleId } = authedContext;
      await seedBudget(coupleId, uid, [
        { name: '식비', monthlyBudget: 500_000 },
        { name: '교통', monthlyBudget: 100_000 },
        { name: '쇼핑', monthlyBudget: 200_000 },
        { name: '여가', monthlyBudget: 300_000 },
      ]);
      // 소진율: 교통 110%(초과) > 식비 80% > 쇼핑 50% > 여가 0%
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 400_000,
        category: '식비',
      });
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 110_000,
        category: '교통',
      });
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 100_000,
        category: '쇼핑',
      });

      const dashboard = await openExpenseTab(page);
      await expect(dashboard.budgetProgressRows).toHaveCount(3);
      await expect(dashboard.budgetProgressRows.first()).toContainText('교통');
      await expect(dashboard.budgetProgressRow('교통')).toContainText('11만원 / 10만원');
      await expect(dashboard.budgetProgressRow('여가')).toHaveCount(0);
      await expect(dashboard.budgetProgressToggle).toContainText('더보기');

      await dashboard.budgetProgressToggle.click();
      await expect(dashboard.budgetProgressRows).toHaveCount(4);
      await expect(dashboard.budgetProgressRow('여가')).toBeVisible();

      await dashboard.budgetProgressToggle.click();
      await expect(dashboard.budgetProgressRows).toHaveCount(3);
    });

    test('카테고리 줄의 예산 수정을 누르면 그 항목의 편집 시트가 열리고, 고친 예산이 돌아와서 보인다', async ({
      authedContext,
    }) => {
      const { page, uid, coupleId } = authedContext;
      await seedBudget(coupleId, uid, [
        { name: '식비', monthlyBudget: 600_000 },
        { name: '교통', monthlyBudget: 100_000 },
      ]);
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 200_000,
        category: '식비',
      });

      const dashboard = await openExpenseTab(page);
      await dashboard.budgetProgressEdit('식비').click();

      const itemsPage = new AnnualPlanItemsPage(page);
      await expect(page.getByTestId('annual-plan-item-form-sheet')).toContainText('식비');
      // 연 720만원 = 한 달 60만원
      await expect(itemsPage.amountInput).toHaveValue('7,200,000');
      await expect(page.getByTestId('plan-item-form-monthly')).toContainText('60만원');

      await itemsPage.amountInput.fill('4800000');
      await itemsPage.saveButton.click();
      await expect(itemsPage.itemRowAmount('식비')).toContainText('480만');

      // ←는 예산 메인이 아니라 보던 대시보드로 돌아간다
      await itemsPage.backButton.click();
      await expect(dashboard.budgetProgressRow('식비')).toContainText('20만원 / 40만원');
      await expect(dashboard.budgetProgressBudget).toContainText('50만원');
    });
  });

  test.describe('지난 달', () => {
    test('오늘 위치 눈금 없이 예산 대비 결과만 보여준다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      const prevMonth = dayjs().subtract(1, 'month');
      await seedBudget(coupleId, uid, [{ name: '식비', monthlyBudget: 600_000 }], prevMonth.year());
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 520_000,
        category: '식비',
        date: prevMonth.date(10).toISOString(),
      });

      const dashboard = await openExpenseTab(page);
      await dashboard.periodPrevButton.click();
      await expect(dashboard.budgetProgressStatus).toHaveText('예산보다 8만원 덜 썼어요');
      await expect(dashboard.budgetProgressPace).toHaveCount(0);
      await expect(dashboard.budgetProgressDaily).toHaveCount(0);
    });
  });
});
