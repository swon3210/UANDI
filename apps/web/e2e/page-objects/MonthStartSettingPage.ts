import { type Page } from '@playwright/test';

/** 가계부 설정의 「한 달 시작일」 행과 바텀 시트 */
export class MonthStartSettingPage {
  constructor(readonly page: Page) {}

  async goto() {
    await this.page.goto('/inner/cashbook/settings');
  }

  get row() {
    return this.page.getByTestId('month-start-setting-row');
  }

  get sheet() {
    return this.page.getByTestId('month-start-sheet');
  }

  get preview() {
    return this.sheet.getByTestId('month-start-preview');
  }

  get shiftSwitch() {
    return this.sheet.getByTestId('month-start-shift');
  }

  async selectDay(label: string) {
    await this.sheet.getByTestId('month-start-day').click();
    await this.page.getByRole('option', { name: label, exact: true }).click();
  }

  async save() {
    await this.sheet.getByTestId('month-start-save').click();
  }
}
