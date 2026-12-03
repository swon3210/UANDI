import { type Page, type Locator } from '@playwright/test';

export class NotificationSettingsPage {
  readonly page: Page;
  readonly header: Locator;
  readonly inactivityReminderSwitch: Locator;
  readonly weeklySummarySwitch: Locator;
  readonly budgetWarningSwitch: Locator;
  readonly recurringTransactionSwitch: Locator;
  /** 2026-12 제거된 레거시 「기록 알림」(시간·요일) UI — 더 이상 보이지 않는지 확인용 */
  readonly legacyTimeInput: Locator;
  readonly legacyDaySelector: Locator;

  constructor(page: Page) {
    this.page = page;
    this.header = page.getByTestId('notification-settings-header');
    this.inactivityReminderSwitch = page.getByTestId('inactivity-reminder-switch');
    this.weeklySummarySwitch = page.getByTestId('weekly-summary-switch');
    this.budgetWarningSwitch = page.getByTestId('budget-warning-switch');
    this.recurringTransactionSwitch = page.getByTestId('recurring-transaction-switch');
    this.legacyTimeInput = page.getByTestId('reminder-time-input');
    this.legacyDaySelector = page.getByTestId('day-selector');
  }

  async goto() {
    await this.page.goto('/inner/cashbook/history/weekly/notifications');
    await this.page.waitForSelector('[data-testid="notification-settings-header"]', {
      timeout: 15000,
    });
  }
}
