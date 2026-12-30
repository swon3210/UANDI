import { type Page, type Locator } from '@playwright/test';

export class CashbookPage {
  readonly page: Page;
  readonly header: Locator;
  readonly addButton: Locator;
  readonly monthlySummary: Locator;

  constructor(page: Page) {
    this.page = page;
    this.header = page.getByTestId('cashbook-header');
    // 헤더의 직접 추가 버튼은 제거됨. 빈 상태의 "추가하기" 버튼으로 폼을 연다.
    this.addButton = page.getByTestId('empty-add-entry-button');
    this.monthlySummary = page.getByTestId('monthly-summary');
  }

  async goto() {
    await this.page.goto('/inner/cashbook/history');
  }

  // 달력 보기 (docs/pages/inner/cashbook-calendar.md)
  get viewListTab() {
    return this.page.getByTestId('history-view-list');
  }

  get viewCalendarTab() {
    return this.page.getByTestId('history-view-calendar');
  }

  get calendar() {
    return this.page.getByTestId('cashbook-calendar');
  }

  /** 날짜 칸. key 는 'YYYY-MM-DD' */
  calendarDay(key: string) {
    return this.page.getByTestId(`calendar-day-${key}`);
  }

  calendarDayExpense(key: string) {
    return this.calendarDay(key).getByTestId('calendar-day-expense');
  }

  calendarDayIncome(key: string) {
    return this.calendarDay(key).getByTestId('calendar-day-income');
  }

  /** 저축·투자 합계 (docs/pages/inner/cashbook-saving.md) */
  calendarDaySaving(key: string) {
    return this.calendarDay(key).getByTestId('calendar-day-saving');
  }

  calendarDayUpcoming(key: string) {
    return this.calendarDay(key).getByTestId('calendar-day-upcoming');
  }

  get calendarDayPanel() {
    return this.page.getByTestId('calendar-day-panel');
  }

  get calendarAddOnDate() {
    return this.page.getByTestId('calendar-add-on-date');
  }

  async openCalendar() {
    await this.viewCalendarTab.click();
    await this.calendar.waitFor({ state: 'visible' });
  }

  // Filter bar + sheet
  get prevMonthButton() {
    return this.page.getByTestId('cashbook-prev-month');
  }

  get nextMonthButton() {
    return this.page.getByTestId('cashbook-next-month');
  }

  get periodLabel() {
    return this.page.getByTestId('cashbook-period-label');
  }

  get yearLabel() {
    return this.page.getByTestId('cashbook-year-label');
  }

  /** 한 달 시작일이 1일이 아닐 때만 보이는 날짜 범위(12.24 ~ 1.24) */
  get periodRange() {
    return this.page.getByTestId('cashbook-period-range');
  }

  get sortSelect() {
    return this.page.getByTestId('cashbook-sort-select');
  }

  get filterTrigger() {
    return this.page.getByTestId('cashbook-filter-trigger');
  }

  get filterCount() {
    return this.page.getByTestId('cashbook-filter-count');
  }

  get filterSheet() {
    return this.page.getByTestId('cashbook-filter-sheet');
  }

  get keywordInput() {
    return this.page.getByTestId('filter-keyword-input');
  }

  periodPreset(preset: string) {
    return this.page.getByTestId(`filter-period-${preset}`);
  }

  get periodStart() {
    return this.page.getByTestId('filter-period-start');
  }

  get periodEnd() {
    return this.page.getByTestId('filter-period-end');
  }

  typeFilter(type: string) {
    return this.page.getByTestId(`filter-type-${type}`);
  }

  creatorChip(uid: string) {
    return this.page.getByTestId(`filter-creator-${uid}`);
  }

  // 카테고리 다중선택 전용 시트(필터 시트 위에 중첩으로 열림)
  get categoryPickerTrigger() {
    return this.page.getByTestId('filter-category-picker-trigger');
  }

  get categoryPickerSheet() {
    return this.page.getByTestId('category-filter-sheet');
  }

  categoryPickerTab(type: string) {
    return this.page.getByTestId(`category-filter-tab-${type}`);
  }

  categoryPickerOption(name: string) {
    return this.page.getByTestId(`filter-category-option-${name}`);
  }

  get categoryPickerApply() {
    return this.page.getByTestId('category-filter-apply');
  }

  /** 현재 타입 탭의 카테고리를 한 번에 선택/해제하는 토글 버튼. */
  get categoryPickerToggleAll() {
    return this.page.getByTestId('category-filter-toggle-all');
  }

  async openCategoryPicker() {
    await this.categoryPickerTrigger.click();
    await this.categoryPickerSheet.waitFor({ state: 'visible' });
  }

  async applyCategoryPicker() {
    await this.categoryPickerApply.click();
    await this.categoryPickerSheet.waitFor({ state: 'hidden' });
  }

  /** 카테고리 picker 열기 → 이름들 토글 → picker 적용까지 한 번에. */
  async selectCategories(...names: string[]) {
    await this.openCategoryPicker();
    for (const name of names) {
      await this.categoryPickerOption(name).click();
    }
    await this.applyCategoryPicker();
  }

  get applyButton() {
    return this.page.getByTestId('filter-apply');
  }

  get resetButton() {
    return this.page.getByTestId('filter-reset');
  }

  get filterResultSummary() {
    return this.page.getByTestId('filter-result-summary');
  }

  async openFilter() {
    await this.filterTrigger.click();
    await this.filterSheet.waitFor({ state: 'visible' });
  }

  async applyFilter() {
    await this.applyButton.click();
    await this.filterSheet.waitFor({ state: 'hidden' });
  }

  // Bottom Sheet form
  get sheet() {
    return this.page.getByRole('dialog');
  }

  get amountInput() {
    return this.page.getByLabel('금액');
  }

  get dateInput() {
    return this.page.getByLabel('날짜');
  }

  get memoInput() {
    return this.page.getByLabel('메모 (선택)');
  }

  get saveButton() {
    return this.sheet.getByRole('button', { name: '저장' });
  }

  get deleteButton() {
    return this.sheet.getByRole('button', { name: '삭제' });
  }

  categoryChip(name: string) {
    return this.page.getByTestId(`category-chip-${name}`);
  }

  recommendedChip(name: string) {
    return this.page.getByTestId(`recommended-chip-${name}`);
  }

  get categoryBreadcrumb() {
    return this.page.getByTestId('category-breadcrumb');
  }

  get categoryHint() {
    return this.page.getByTestId('category-hint');
  }

  get categoryRecommendations() {
    return this.page.getByTestId('category-recommendations');
  }

  typeTab(name: string) {
    return this.sheet.getByRole('tab', { name });
  }

  entryCard(id: string) {
    return this.page.getByTestId(`entry-card-${id}`);
  }

  // 내역 나누기 (docs/pages/inner/cashbook-split.md)
  get splitButton() {
    return this.page.getByTestId('entry-form-split');
  }

  get splitSheet() {
    return this.page.getByTestId('split-entry-sheet');
  }

  get splitRemainderAmount() {
    return this.page.getByTestId('split-remainder-amount');
  }

  get splitRows() {
    return this.page.getByTestId('split-row');
  }

  get splitAddRow() {
    return this.page.getByTestId('split-add-row');
  }

  get splitSubmit() {
    return this.page.getByTestId('split-submit');
  }

  /** 내역 카드를 눌러 수정 시트를 열고 나누기 시트로 넘어간다. */
  async openSplit(entryId: string) {
    await this.entryCard(entryId).click();
    await this.splitButton.click();
    await this.splitSheet.waitFor({ state: 'visible' });
  }

  /** n번째(0부터) 추가 줄의 카테고리 선택지를 연다. */
  async openSplitRowCategory(index: number) {
    await this.splitRows.nth(index).getByTestId('split-row-category').click();
  }

  /** n번째(0부터) 추가 줄에 카테고리와 금액을 채운다. */
  async fillSplitRow(index: number, category: string, amount: number) {
    await this.openSplitRowCategory(index);
    await this.page.getByRole('option', { name: category, exact: true }).click();
    await this.splitRows.nth(index).getByTestId('split-row-amount').fill(String(amount));
  }

  // 영수증으로 채우기 (docs/pages/inner/cashbook-split.md 「2단계」)
  get splitItems() {
    return this.page.getByTestId('split-item');
  }

  /** 이름으로 찾은 품목 줄 */
  splitItem(name: string) {
    return this.splitItems.filter({ hasText: name });
  }

  /** 영수증 사진을 올리고 품목이 채워질 때까지 기다린다. */
  async attachSplitReceipt(
    file:
      | { name: string; mimeType: string; buffer: Buffer }
      | { name: string; mimeType: string; buffer: Buffer }[]
  ) {
    await this.page.getByTestId('split-receipt-file-input').setInputFiles(file);
  }

  /** 품목을 다른 카테고리로 옮긴다. */
  async moveSplitItem(name: string, category: string) {
    await this.splitItem(name).getByTestId('split-item-move').click();
    await this.page.getByRole('option', { name: category, exact: true }).click();
  }

  // 예측 점선 박스 (SYNC-02~05)
  get predictionPrompt() {
    return this.page.getByTestId('prediction-prompt-box');
  }

  get predictionConfirm() {
    return this.page.getByTestId('prediction-confirm');
  }

  get predictionReject() {
    return this.page.getByTestId('prediction-reject');
  }

  get predictionEdit() {
    return this.page.getByTestId('prediction-edit');
  }

  // 회고 배너 (SYNC-06)
  get retroBanner() {
    return this.page.getByTestId('prediction-retro-banner');
  }

  get retroItem() {
    return this.page.getByTestId('retro-item');
  }

  get retroConfirm() {
    return this.page.getByTestId('retro-confirm');
  }

  get retroReject() {
    return this.page.getByTestId('retro-reject');
  }

  get retroDismiss() {
    return this.page.getByTestId('retro-dismiss');
  }

  async addEntry(options: {
    type?: string;
    amount: number;
    category: string;
    description?: string;
  }) {
    await this.addButton.click();
    await this.sheet.waitFor({ state: 'visible' });

    if (options.type) {
      await this.typeTab(options.type).click();
    }

    await this.amountInput.fill(String(options.amount));

    // 카테고리 칩이 렌더링될 때까지 대기 후 클릭 (자동 스크롤)
    const chip = this.categoryChip(options.category);
    await chip.waitFor({ state: 'attached', timeout: 10000 });
    await chip.scrollIntoViewIfNeeded();
    await chip.click();

    if (options.description) {
      await this.memoInput.fill(options.description);
    }

    await this.saveButton.click();
  }
}
