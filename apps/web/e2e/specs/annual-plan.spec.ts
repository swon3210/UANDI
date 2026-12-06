import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { AnnualPlanPage } from '../page-objects/AnnualPlanPage';
import { seedCashbookCategory, seedAnnualPlan, seedAnnualPlanItem } from '../helpers/emulator';

// 위저드/일괄수정/보고서 관련 신규 spec 은 별도 파일에서 다룬다.
// 본 파일은 메인(목표) 페이지의 hero + 카테고리 카드 표시만 검증한다.
// 계획이 없으면 메인은 위저드로 리디렉트하므로, 수입·지출 항목이 있는 계획을 먼저 시드한다.

async function seedPlanWithItems(coupleId: string, uid: string) {
  const planId = await seedAnnualPlan(coupleId, new Date().getFullYear(), uid);
  const catIncome = await seedCashbookCategory(coupleId, {
    group: 'income',
    subGroup: 'regular_income',
    name: '정기급여',
    icon: 'wallet',
    sortOrder: 0,
  });
  const catExpense = await seedCashbookCategory(coupleId, {
    group: 'expense',
    subGroup: 'fixed_expense',
    name: '월세',
    icon: 'house',
    sortOrder: 0,
  });
  await seedAnnualPlanItem(coupleId, planId, {
    categoryId: catIncome,
    group: 'income',
    subGroup: 'regular_income',
    monthlyAmounts: Array(12).fill(3_000_000),
    inputMode: 'regular',
    baseMonthlyAmount: 3_000_000,
  });
  await seedAnnualPlanItem(coupleId, planId, {
    categoryId: catExpense,
    group: 'expense',
    subGroup: 'fixed_expense',
    monthlyAmounts: Array(12).fill(800_000),
    inputMode: 'regular',
    baseMonthlyAmount: 800_000,
  });
}

test.describe('연간 예산', () => {
  test.describe('목표 메인', () => {
    test('메인 진입 시 hero 카드와 2개 카테고리 카드(수입/지출)가 표시된다', async ({
      authedContext,
    }) => {
      const { page, coupleId, uid } = authedContext;
      await seedPlanWithItems(coupleId, uid);

      const annualPage = new AnnualPlanPage(page);
      await annualPage.goto();

      await expect(annualPage.heroCard).toBeVisible();
      await expect(annualPage.goalCard('income')).toBeVisible();
      await expect(annualPage.goalCard('expense')).toBeVisible();
    });

    test('헤더의 더보기 메뉴에서 이름이 적힌 항목으로 다시 세우기에 들어간다', async ({
      authedContext,
    }) => {
      const { page, coupleId, uid } = authedContext;
      await seedPlanWithItems(coupleId, uid);

      const annualPage = new AnnualPlanPage(page);
      await annualPage.goto();
      await expect(annualPage.heroCard).toBeVisible();

      // 이름 없는 아이콘 버튼 대신 더보기 하나만 둔다
      await expect(page.getByTestId('annual-plan-redo')).toHaveCount(0);
      await page.getByTestId('annual-plan-more').click();

      const redo = page.getByTestId('annual-plan-redo');
      await expect(redo).toHaveText('처음부터 다시 세우기');
      await redo.click();
      await page.waitForURL(/\/inner\/cashbook\/plan\/annual\/wizard/, { timeout: 60000 });
    });
  });
});
