import { type Page, type Locator } from '@playwright/test';

/** 현금흐름 — 앞으로의 돈 (docs/pages/inner/cashbook-forecast.md) */
export class ForecastPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('/inner/cashbook/cashflow');
    await this.summary.waitFor({ state: 'visible' });
  }

  get summary(): Locator {
    return this.page.getByTestId('forecast-summary');
  }

  get todayBalance(): Locator {
    return this.page.getByTestId('forecast-today-balance');
  }

  /** 결론 카드의 날짜 버튼("3월 20일 (토)"). data-date = 'YYYY-MM-DD' */
  get dateButton(): Locator {
    return this.page.getByTestId('forecast-date-button');
  }

  /** 고른 날의 잔액 */
  get endBalance(): Locator {
    return this.page.getByTestId('forecast-end-balance');
  }

  /** 근거 줄 — kind = inflow | outflow | variable */
  breakdown(kind: 'inflow' | 'outflow' | 'variable'): Locator {
    return this.page.getByTestId(`forecast-breakdown-${kind}`);
  }

  get farNotice(): Locator {
    return this.page.getByTestId('forecast-far-notice');
  }

  get dateSheet(): Locator {
    return this.page.getByTestId('forecast-date-sheet');
  }

  get dateSheetBalance(): Locator {
    return this.page.getByTestId('forecast-date-balance');
  }

  shortcut(kind: 'monthEnd' | 'payday' | 'default'): Locator {
    return this.page.locator(`[data-testid="forecast-date-shortcut"][data-kind="${kind}"]`);
  }

  async openDateSheet() {
    await this.dateButton.click();
    await this.dateSheet.waitFor({ state: 'visible' });
  }

  /** 열린 날짜 시트에서 그 달로 넘겨 날짜를 누른다. date = 'YYYY-MM-DD' */
  async pickDate(date: string) {
    const title = this.page.getByTestId('forecast-date-month');
    const target = date.slice(0, 7);
    for (let i = 0; i < 13; i += 1) {
      const shown = (await title.getAttribute('data-month'))!;
      if (shown === target) break;
      const step = target < shown ? 'prev' : 'next';
      await this.page.getByTestId(`forecast-date-${step}`).click();
    }
    await this.page.getByTestId(`forecast-day-${date}`).click();
  }

  async closeDateSheet() {
    await this.page.getByTestId('forecast-date-done').click();
    await this.dateSheet.waitFor({ state: 'hidden' });
  }

  get lowest(): Locator {
    return this.page.getByTestId('forecast-lowest');
  }

  get staleNotice(): Locator {
    return this.page.getByTestId('forecast-stale-notice');
  }

  get balanceButton(): Locator {
    return this.page.getByTestId('forecast-balance-button');
  }

  /** 월별 요약 가로 스크롤 줄 */
  get monthStrip(): Locator {
    return this.page.getByTestId('forecast-month-strip');
  }

  get months(): Locator {
    return this.page.getByTestId('forecast-month');
  }

  /** 월별 요약 카드. data-month = 'YYYY-MM' */
  month(key: string): Locator {
    return this.page.locator(`[data-testid="forecast-month"][data-month="${key}"]`);
  }

  get items(): Locator {
    return this.page.getByTestId('forecast-item');
  }

  /** 출처별 항목 — data-source = recurrence | plan | entry */
  itemsOf(source: 'recurrence' | 'plan' | 'entry'): Locator {
    return this.page.locator(`[data-testid="forecast-item"][data-source="${source}"]`);
  }

  /** 화면 아래에 떠 있는 [말랑이에게 계획 말하기] 버튼 */
  get askAssistant(): Locator {
    return this.page.getByTestId('forecast-ask-assistant');
  }

  get empty(): Locator {
    return this.page.getByTestId('forecast-empty');
  }

  get planSheet(): Locator {
    return this.page.getByTestId('forecast-plan-sheet');
  }

  get balanceSheet(): Locator {
    return this.page.getByTestId('forecast-balance-sheet');
  }

  async setBalance(amount: number) {
    await this.balanceButton.click();
    await this.balanceSheet.waitFor({ state: 'visible' });
    await this.page.getByTestId('forecast-balance-input').fill(String(amount));
    await this.page.getByTestId('forecast-balance-save').click();
    await this.balanceSheet.waitFor({ state: 'hidden' });
  }

  /** 계획 시트의 이름·금액·날짜를 채운다(카테고리는 기본값). date = YYYY-MM-DD */
  async fillPlan(values: { name?: string; amount?: number; date?: string }) {
    if (values.name !== undefined) {
      await this.page.getByTestId('forecast-plan-name').fill(values.name);
    }
    if (values.amount !== undefined) {
      await this.page.getByTestId('forecast-plan-amount').fill(String(values.amount));
    }
    if (values.date !== undefined) {
      await this.page.getByTestId('forecast-plan-date').fill(values.date);
    }
  }

  async savePlan() {
    await this.page.getByTestId('forecast-plan-save').click();
    await this.planSheet.waitFor({ state: 'hidden' });
  }
}
