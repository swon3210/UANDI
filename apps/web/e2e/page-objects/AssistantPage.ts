import { expect, type Locator, type Page } from '@playwright/test';

/**
 * 말랑이 대화 페이지(/inner/cashbook/assistant) Page Object.
 * 명세: docs/pages/inner/cashbook-assistant.md
 */
export class AssistantPage {
  readonly page: Page;
  readonly root: Locator;
  readonly welcome: Locator;
  readonly input: Locator;
  readonly sendButton: Locator;
  readonly fileInput: Locator;
  readonly backButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.root = page.getByTestId('assistant-page');
    this.welcome = page.getByTestId('assistant-welcome');
    this.input = page.getByTestId('assistant-input');
    this.sendButton = page.getByTestId('assistant-send');
    this.fileInput = page.getByTestId('assistant-file-input');
    this.backButton = page.getByTestId('header-back');
  }

  async goto() {
    await this.page.goto('/inner/cashbook/assistant');
    await expect(this.root).toBeVisible();
  }

  /** 대시보드의 + 버튼으로 들어온다(앱 안 이동 기록이 생긴다). */
  async openFromDashboard() {
    await this.page.goto('/inner/cashbook');
    await expect(this.page.getByTestId('dashboard-header')).toBeVisible();
    await this.page.getByTestId('cashbook-fab').click();
    await this.page.waitForURL(/\/inner\/cashbook\/assistant/);
    await expect(this.root).toBeVisible();
  }

  suggestion(
    key: 'addEntry' | 'attachPhoto' | 'attachFile' | 'viewThisMonth' | 'setBudget' | 'howToAttach'
  ) {
    return this.page.getByTestId(`assistant-suggestion-${key}`);
  }

  messages(role: 'user' | 'assistant') {
    return this.page.locator(`[data-testid="chat-message"][data-role="${role}"]`);
  }

  lastAssistantMessage() {
    return this.messages('assistant').last();
  }

  /** 메시지를 보내고 말랑이의 답이 끝날 때까지 기다린다(API 라우트 첫 컴파일 감안). */
  async send(text: string) {
    const before = await this.messages('assistant').count();
    await this.input.fill(text);
    await this.sendButton.click();
    await this.waitForReply(before);
  }

  async sendWithFiles(text: string, files: { name: string; mimeType: string; buffer: Buffer }[]) {
    const before = await this.messages('assistant').count();
    await this.fileInput.setInputFiles(files);
    await expect(this.page.getByTestId('ai-parse-thumbnail-0')).toBeVisible();
    if (text) await this.input.fill(text);
    await this.sendButton.click();
    await this.waitForReply(before);
  }

  /** 말랑이가 답하지 못했을 때의 안내에서 수동 입력 폼을 연다(미리 한도를 채워 둔다: seedAiUsage). */
  async openManualEntryFromNotice() {
    await this.send('점심 김치찌개 9000원');
    await this.notice.getByTestId('assistant-notice-manual').click();
  }

  private async waitForReply(countBefore: number) {
    await expect(this.messages('assistant')).toHaveCount(countBefore + 1, { timeout: 20000 });
    await expect(this.lastAssistantMessage()).toHaveAttribute('data-state', 'done', {
      timeout: 30000,
    });
  }

  get savedCard() {
    return this.page.getByTestId('saved-entries-card').last();
  }

  get entryProposal() {
    return this.page.getByTestId('entry-proposal-card').last();
  }

  get entryEditProposal() {
    return this.page.getByTestId('entry-edit-proposal-card').last();
  }

  get navigationCard() {
    return this.page.getByTestId('navigation-card').last();
  }

  /** 데이터로 답한 뒤 붙는 "자세히 보기" 링크 */
  get detailsLink() {
    return this.page.getByTestId('details-link').last();
  }

  get categoryProposal() {
    return this.page.getByTestId('category-proposal-card').last();
  }

  get aiSettingsProposal() {
    return this.page.getByTestId('ai-settings-proposal-card').last();
  }

  get recurrenceProposal() {
    return this.page.getByTestId('recurrence-proposal-card').last();
  }

  /** 앞으로의 돈 — 계획·잔액 확인 카드 (data-mode = addPlan | updatePlan | removePlan | balance) */
  get forecastProposal() {
    return this.page.getByTestId('forecast-proposal-card').last();
  }

  get entryListCard() {
    return this.page.getByTestId('entry-list-card').last();
  }

  get nudgeCard() {
    return this.page.getByTestId('nudge-proposal-card').last();
  }

  get budgetProposal() {
    return this.page.getByTestId('budget-proposal-card').last();
  }

  get notice() {
    return this.page.getByTestId('assistant-notice').last();
  }

  /** 여러 건을 손으로 적었을 때 붙는 내역 올리기 안내 */
  get attachHint() {
    return this.page.getByTestId('assistant-attach-hint');
  }

  /** 내역 올리는 방법 안내 */
  get attachGuide() {
    return this.page.getByTestId('assistant-attach-guide');
  }

  /** 확인 카드 안의 실행 버튼 */
  confirmIn(card: Locator) {
    return card.getByTestId('action-card-confirm');
  }

  cancelIn(card: Locator) {
    return card.getByTestId('action-card-cancel');
  }
}
