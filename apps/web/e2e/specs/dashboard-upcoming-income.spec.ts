import { expect } from '@playwright/test';
import dayjs from 'dayjs';
import { test } from '../fixtures/auth.fixture';
import { DashboardPage } from '../page-objects/DashboardPage';
import {
  seedCashbookCategory,
  seedCashbookEntry,
  seedDefaultCategories,
} from '../helpers/emulator';

// 대시보드 전체 탭의 "들어올 돈" 카드 — 아직 들어오지 않은 고정 수입(정기 발생)을 보여 준다.
// 명세: docs/pages/02-dashboard.md 「그룹 탭」의 들어올 돈 카드
//
// 발생일을 '오늘'로 두면 어느 날 돌려도 `오늘 ≤ 발생일 ≤ 이번 달 말일` 안에 든다.
const TODAY = new Date().getDate();

async function seedSalary(coupleId: string, expectedAmount = 3000000) {
  await seedCashbookCategory(coupleId, {
    group: 'income',
    subGroup: 'regular_income',
    name: '정기급여',
    icon: 'briefcase',
    recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: TODAY, expectedAmount },
  });
}

test.describe('대시보드 — 들어올 돈(예정 고정 수입)', () => {
  test('아직 들어오지 않은 고정 수입이 전체 탭에 예정으로 보이고 수입 합계에는 들어가지 않는다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await seedSalary(coupleId);
    // 고정 지출의 정기 발생은 이 카드에 나오지 않는다
    await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '월세테스트',
      icon: 'house',
      recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: TODAY, expectedAmount: 500000 },
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '김치찌개',
    });

    const dashboard = new DashboardPage(page);
    await dashboard.goto();

    await expect(dashboard.upcomingIncome).toBeVisible();
    await expect(dashboard.upcomingIncome).toContainText('들어올 돈');
    const row = page.getByTestId('upcoming-income-item-정기급여');
    await expect(row).toContainText('+3,000,000원');
    await expect(row).toContainText(`${dayjs().month() + 1}월 ${TODAY}일 예정`);
    await expect(dashboard.upcomingIncome).not.toContainText('월세테스트');

    // 게이지: 실제 수입은 0원 그대로, 예정분만 옆에 덧붙는다
    await expect(dashboard.meterIncome).toHaveText('0원');
    await expect(dashboard.meterUpcomingIncome).toHaveText('예정 +3,000,000원');
  });

  test('이번 달에 그 수입이 이미 기록됐으면 예정에서 빠진다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await seedSalary(coupleId);
    await seedCashbookEntry(coupleId, uid, {
      type: 'income',
      amount: 3000000,
      category: '정기급여',
    });

    const dashboard = new DashboardPage(page);
    await dashboard.goto();

    await expect(dashboard.meterIncome).toHaveText('3,000,000원');
    await expect(dashboard.upcomingIncome).toHaveCount(0);
    await expect(dashboard.meterUpcomingIncome).toHaveCount(0);
  });

  test('이번 달 내역이 없어도 예정 수입은 보이고, 지난 달로 옮기면 사라진다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await seedSalary(coupleId);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();

    await expect(page.getByTestId('dashboard-empty')).toBeVisible();
    await expect(dashboard.upcomingIncome).toBeVisible();

    await dashboard.periodPrevButton.click();
    await expect(page.getByTestId('dashboard-empty')).toBeVisible();
    await expect(dashboard.upcomingIncome).toHaveCount(0);
  });

  test('현금흐름 보기를 누르면 현금흐름 화면으로 간다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await seedSalary(coupleId);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();

    await dashboard.upcomingIncomeCashflow.click();
    await page.waitForURL(/\/inner\/cashbook\/cashflow/);
  });
});
