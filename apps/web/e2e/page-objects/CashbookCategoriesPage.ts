import { type Page, type Locator } from '@playwright/test';

export class CashbookCategoriesPage {
  readonly page: Page;
  readonly header: Locator;
  readonly backButton: Locator;
  readonly addButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.header = page.getByTestId('categories-header');
    this.backButton = page.getByTestId('header-left');
    this.addButton = page.getByRole('button', { name: '카테고리 추가' });
  }

  async goto() {
    // 기본 탭은 지출이지만, 기존 테스트 대부분이 수입 탭에서 시작한다고 가정해 수입 탭으로 연다.
    // 기본 탭 동작은 URL 을 직접 여는 테스트가 따로 검증한다.
    await this.page.goto('/inner/cashbook/categories?group=income');
  }

  tab(name: string) {
    return this.page.getByRole('tab', { name });
  }

  async selectTab(name: string) {
    await this.tab(name).click();
  }

  sectionHeader(name: string) {
    return this.page.getByTestId(`subgroup-header-${name}`);
  }

  // 부모 카테고리 카드/행 (testid는 부모/자식 공통)
  categoryItem(name: string) {
    return this.page.getByTestId(`category-item-${name}`);
  }

  // 자식 카테고리 chip
  childChip(name: string) {
    return this.page.getByTestId(`category-child-${name}`);
  }

  // Bottom Sheet form
  get sheet() {
    return this.page.getByRole('dialog');
  }

  get nameInput() {
    return this.page.getByLabel('이름');
  }

  get descriptionInput() {
    return this.page.getByLabel('설명 (선택)');
  }

  get examplesInput() {
    return this.page.getByLabel('예시 항목 (선택)');
  }

  get saveButton() {
    return this.page.getByRole('button', { name: '저장' });
  }

  // 편집 시트 본문 맨 아래의 하위 추가·삭제
  get addChildAction() {
    return this.sheet.getByTestId('category-add-child');
  }

  get deleteAction() {
    return this.sheet.getByTestId('category-delete');
  }

  // 저장하면 달라지는 것 안내
  get renameNotice() {
    return this.page.getByTestId('category-rename-notice');
  }

  get moveNotice() {
    return this.page.getByTestId('category-move-notice');
  }

  subGroupOption(label: string) {
    return this.sheet.getByRole('radio', { name: label, exact: true });
  }

  async pickSubGroup(label: string) {
    await this.sheet.getByText(label, { exact: true }).click();
  }

  // ── 접힌 설정 ──
  get recurrenceRow() {
    return this.page.getByTestId('category-recurrence-row');
  }

  get detailsRow() {
    return this.page.getByTestId('category-details-row');
  }

  async pickIcon(icon: string) {
    await this.page.getByTestId('category-look-trigger').click();
    await this.page.getByTestId(`icon-option-${icon}`).click();
  }

  // 자식 추가 시트 안의 잠긴 부모 표시
  get lockedParentLabel() {
    return this.page.getByTestId('locked-parent');
  }

  // ── 정기 발생(고정 지출·수입) 섹션 ──
  get recurrenceSection() {
    return this.page.getByTestId('recurrence-section');
  }

  get recurrenceSwitch() {
    return this.page.getByTestId('recurrence-enabled-switch');
  }

  // 주기·날짜 기준·미리 알림은 한 번 더 접혀 있다
  get recurrenceMoreRow() {
    return this.page.getByTestId('recurrence-more-row');
  }

  recurrenceKind(kind: 'dayOfMonth' | 'nthWeekday') {
    return this.page.getByTestId(`recurrence-kind-${kind}`);
  }

  get recurrenceDayInput() {
    return this.page.getByTestId('recurrence-day-input');
  }

  recurrenceWeekButton(week: number) {
    return this.page.getByTestId(`recurrence-week-${week}`);
  }

  recurrenceWeekdayButton(weekday: number) {
    return this.page.getByTestId(`recurrence-weekday-${weekday}`);
  }

  get recurrenceLeadInput() {
    return this.page.getByTestId('recurrence-lead-input');
  }

  get recurrenceAmountInput() {
    return this.page.getByTestId('recurrence-amount-input');
  }

  // 발생일 자동 기록 (docs/pages/inner/cashbook-recurring-auto-record.md)
  get autoRecordSwitch() {
    return this.page.getByTestId('recurrence-auto-record-switch');
  }

  payerChip(uid: string) {
    return this.page.getByTestId(`recurrence-payer-${uid}`);
  }

  // 카테고리 카드 정기 배지 안의 "자동 기록" 표식
  autoRecordMark(name: string) {
    return this.categoryItem(name).getByTestId('category-auto-record-mark');
  }

  // 카테고리 카드에 노출되는 정기 발생 배지
  recurrenceBadge(name: string) {
    return this.categoryItem(name).getByTestId('category-recurrence-badge');
  }

  // 자식 chip에 노출되는 정기 발생 배지
  childRecurrenceBadge(name: string) {
    return this.childChip(name).getByTestId('category-recurrence-badge');
  }

  async openEdit(name: string) {
    await this.categoryItem(name).getByRole('button').first().click();
  }

  async openEditChild(name: string) {
    await this.childChip(name).click();
  }

  private async fillForm(
    name: string,
    options?: { icon?: string; description?: string; examples?: string[] }
  ) {
    await this.nameInput.fill(name);
    if (options?.icon) await this.pickIcon(options.icon);
    if (options?.description || options?.examples) await this.detailsRow.click();
    if (options?.description) await this.descriptionInput.fill(options.description);
    for (const ex of options?.examples ?? []) {
      await this.examplesInput.fill(ex);
      await this.examplesInput.press('Enter');
    }
    await this.saveButton.click();
  }

  async addCategory(
    name: string,
    options?: { icon?: string; description?: string; examples?: string[] }
  ) {
    await this.addButton.click();
    await this.fillForm(name, options);
  }

  async openAddChild(parentName: string) {
    await this.openEdit(parentName);
    await this.addChildAction.click();
    await this.lockedParentLabel.waitFor();
  }

  async addChildCategory(
    parentName: string,
    childName: string,
    options?: { icon?: string; description?: string; examples?: string[] }
  ) {
    await this.openAddChild(parentName);
    await this.fillForm(childName, options);
  }

  async editCategory(oldName: string, newName: string) {
    await this.openEdit(oldName);
    await this.fillForm(newName);
  }

  async editChildCategory(oldName: string, newName: string) {
    await this.openEditChild(oldName);
    await this.fillForm(newName);
  }

  async deleteCategory(name: string) {
    await this.openEdit(name);
    await this.deleteAction.click();
  }

  async deleteChildCategory(name: string) {
    await this.openEditChild(name);
    await this.deleteAction.click();
  }
}
