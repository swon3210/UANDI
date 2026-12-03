import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { seedNotificationSettings } from '../helpers/emulator';
import { NotificationSettingsPage } from '../page-objects/NotificationSettingsPage';

// 알림 설정 — docs/pages/inner/cashbook-notifications.md, cashbook-engagement-push.md
test.describe('알림 설정', () => {
  test('설정이 없으면 미입력 리마인더·주간 요약이 켜진 채로 보인다', async ({ authedContext }) => {
    const { page } = authedContext;

    const notifPage = new NotificationSettingsPage(page);
    await notifPage.goto();

    await expect(notifPage.header).toBeVisible();
    await expect(notifPage.header).toContainText('알림 설정');

    // 기록 알림 섹션: 두 토글 모두 기본 켜짐
    await expect(notifPage.inactivityReminderSwitch).toBeChecked();
    await expect(notifPage.weeklySummarySwitch).toBeChecked();

    // 예산 경고 토글이 표시됨
    await expect(notifPage.budgetWarningSwitch).toBeVisible();
  });

  test('발송되지 않던 시간·요일 선택은 더 이상 보이지 않는다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;

    // 예전에 「기록 알림」을 켜 둔 유저의 문서
    await seedNotificationSettings(uid, {
      coupleId,
      recordReminderEnabled: true,
      recordReminderTime: '20:00',
      recordReminderDays: [1, 3, 5],
    });

    const notifPage = new NotificationSettingsPage(page);
    await notifPage.goto();

    await expect(notifPage.inactivityReminderSwitch).toBeVisible();
    await expect(notifPage.legacyTimeInput).toHaveCount(0);
    await expect(notifPage.legacyDaySelector).toHaveCount(0);
  });

  test('리마인더와 주간 요약을 끄고 저장하면 새로고침 후에도 꺼져 있다', async ({
    authedContext,
  }) => {
    const { page } = authedContext;

    const notifPage = new NotificationSettingsPage(page);
    await notifPage.goto();

    await notifPage.inactivityReminderSwitch.click();
    await notifPage.weeklySummarySwitch.click();
    await expect(notifPage.inactivityReminderSwitch).not.toBeChecked();
    await expect(notifPage.weeklySummarySwitch).not.toBeChecked();

    await page.getByRole('button', { name: '저장' }).click();
    await expect(page.getByText('알림 설정이 저장되었습니다')).toBeVisible({ timeout: 5000 });

    await notifPage.goto();

    await expect(notifPage.inactivityReminderSwitch).not.toBeChecked();
    await expect(notifPage.weeklySummarySwitch).not.toBeChecked();
    // 건드리지 않은 토글은 그대로
    await expect(notifPage.budgetWarningSwitch).toBeChecked();
  });

  test('기존 설정이 있으면 불러와서 표시한다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;

    // 새 필드가 없는 기존 문서 + 예산 경고 꺼짐
    await seedNotificationSettings(uid, { coupleId, budgetWarningEnabled: false });

    const notifPage = new NotificationSettingsPage(page);
    await notifPage.goto();

    // 저장된 값은 그대로, 없는 필드는 켜짐으로 본다
    await expect(notifPage.budgetWarningSwitch).not.toBeChecked();
    await expect(notifPage.inactivityReminderSwitch).toBeChecked();
    await expect(notifPage.weeklySummarySwitch).toBeChecked();
  });

  test('주간 요약만 꺼 둔 설정을 불러오면 그 토글만 꺼져 있다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;

    await seedNotificationSettings(uid, { coupleId, weeklySummaryEnabled: false });

    const notifPage = new NotificationSettingsPage(page);
    await notifPage.goto();

    await expect(notifPage.weeklySummarySwitch).not.toBeChecked();
    await expect(notifPage.inactivityReminderSwitch).toBeChecked();
  });
});
