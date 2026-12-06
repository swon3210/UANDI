import { expect, type Page } from '@playwright/test';

/** 대시보드 상단의 알림 한 줄을 눌러 알림 시트(권유·요청·초대 카드)를 연다. */
export async function openDashboardNotices(page: Page) {
  await page.getByTestId('dashboard-notice-strip').click();
  await expect(page.getByTestId('dashboard-notice-sheet')).toBeVisible();
}
