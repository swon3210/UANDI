import { type Page, type Locator } from '@playwright/test';

export class DashboardPage {
  readonly page: Page;
  readonly header: Locator;

  // 가계부 대시보드
  readonly periodSelector: Locator;
  readonly periodTabMonthly: Locator;
  readonly periodTabYearly: Locator;

  readonly periodNavigator: Locator;
  readonly periodNavLabel: Locator;
  readonly periodPrevButton: Locator;
  readonly periodNextButton: Locator;
  readonly periodPickerSheet: Locator;
  readonly periodPickerPrev: Locator;
  readonly periodPickerNext: Locator;
  readonly periodPickerTitle: Locator;

  periodPickerMonth(month: number): Locator {
    return this.page.getByTestId(`period-picker-month-${month}`);
  }

  periodPickerYear(year: number): Locator {
    return this.page.getByTestId(`period-picker-year-${year}`);
  }

  readonly groupTabs: Locator;
  readonly groupTabAll: Locator;
  readonly groupTabIncome: Locator;
  readonly groupTabExpense: Locator;
  readonly groupTabInvestment: Locator;

  readonly subGroupTabs: Locator;

  subGroupTab(name: string): Locator {
    return this.subGroupTabs.getByRole('tab', { name });
  }

  readonly totalAmount: Locator;
  readonly periodCompare: Locator;
  readonly trendChart: Locator;
  readonly categoryDonut: Locator;
  readonly categoryDonutBack: Locator;

  categoryDonutItem(name: string): Locator {
    return this.page.getByTestId(`category-donut-item-${name}`);
  }
  readonly emptyState: Locator;

  // 기간 비교 차트
  readonly comparePeriodButton: Locator;
  readonly comparePeriodLabel: Locator;
  readonly comparePickerSheet: Locator;
  readonly compareSummary: Locator;
  readonly compareDelta: Locator;
  readonly compareDeltaEmoji: Locator;
  readonly compareCategoryButton: Locator;
  readonly compareCategorySheet: Locator;
  readonly compareCategorySearch: Locator;
  readonly compareCategoryApply: Locator;
  readonly compareCategoryClear: Locator;
  readonly compareSummaryCaption: Locator;
  readonly donutCategoryButton: Locator;
  readonly meterPercent: Locator;
  readonly meterIncome: Locator;
  readonly meterExpense: Locator;
  readonly meterStatus: Locator;
  readonly recentEntries: Locator;
  readonly recentEntriesAll: Locator;
  readonly upcomingIncome: Locator;
  readonly upcomingIncomeCashflow: Locator;
  readonly meterUpcomingIncome: Locator;

  // 예산 진행 (지출 합계 카드 안)
  readonly budgetProgress: Locator;
  readonly budgetProgressBar: Locator;
  readonly budgetProgressBudget: Locator;
  readonly budgetProgressPace: Locator;
  readonly budgetProgressStatus: Locator;
  readonly budgetProgressDaily: Locator;
  readonly budgetProgressUnbudgeted: Locator;
  readonly budgetProgressRows: Locator;
  readonly budgetProgressToggle: Locator;
  readonly budgetProgressOverCount: Locator;

  /** 카테고리 줄의 예산 수정 버튼 */
  budgetProgressEdit(name: string): Locator {
    return this.page.getByTestId(`budget-progress-edit-${name}`);
  }

  /** 예산이 있는 상위 카테고리 한 줄 */
  budgetProgressRow(name: string): Locator {
    return this.page.getByTestId(`budget-progress-row-${name}`);
  }

  /** AI 요약의 큰 변화 카테고리 행 */
  compareAiSummaryItem(name: string): Locator {
    return this.page.getByTestId(`compare-ai-summary-item-${name}`);
  }

  /** AI 요약 행의 막대 (비교 대상 / 이번 달) */
  compareAiSummaryBar(name: string, which: 'compare' | 'current'): Locator {
    return this.page.getByTestId(`compare-ai-summary-bar-${which}-${name}`);
  }

  /** AI 요약 행의 AI 한 줄 이유 */
  compareAiSummaryReason(name: string): Locator {
    return this.page.getByTestId(`compare-ai-summary-reason-${name}`);
  }

  /** 카테고리 선택 시트의 상위 카테고리 묶음(헤더 + 하위 목록) */
  compareCategoryGroup(name: string): Locator {
    return this.page.getByTestId(`compare-category-group-${name}`);
  }

  /** 상위 카테고리 행(하위 전체 선택/해제) */
  compareCategoryGroupToggle(name: string): Locator {
    return this.page.getByTestId(`compare-category-group-toggle-${name}`);
  }

  /** 카테고리 선택 시트의 목록 항목 */
  compareCategoryOption(name: string): Locator {
    return this.page.getByTestId(`compare-category-option-${name}`);
  }

  // 기간 비교 — 평소(중위값) 비교 대상·AI 분석 진입
  readonly compareTargetMedian: Locator;
  readonly compareUnavailable: Locator;
  readonly compareAiAnalysis: Locator;
  readonly compareAiSummary: Locator;
  readonly compareAiSummaryCard: Locator;
  readonly compareAiSummaryRetry: Locator;
  readonly compareAiSummaryOverall: Locator;

  // 제거된 영역 검증용
  readonly medianCompare: Locator;
  readonly recentPhotosSection: Locator;
  readonly monthlySummarySection: Locator;

  constructor(page: Page) {
    this.page = page;
    this.header = page.getByTestId('dashboard-header');

    this.periodSelector = page.getByTestId('period-selector');
    this.periodTabMonthly = this.periodSelector.getByRole('tab', { name: '월간' });
    this.periodTabYearly = this.periodSelector.getByRole('tab', { name: '연간' });

    this.periodNavigator = page.getByTestId('period-navigator');
    this.periodNavLabel = page.getByTestId('period-nav-label');
    this.periodPrevButton = page.getByTestId('period-prev');
    this.periodNextButton = page.getByTestId('period-next');
    this.periodPickerSheet = page.getByTestId('period-picker-sheet');
    this.periodPickerPrev = page.getByTestId('period-picker-prev');
    this.periodPickerNext = page.getByTestId('period-picker-next');
    this.periodPickerTitle = page.getByTestId('period-picker-title');

    this.groupTabs = page.getByTestId('group-tabs');
    this.groupTabAll = this.groupTabs.getByRole('tab', { name: '전체' });
    this.groupTabIncome = this.groupTabs.getByRole('tab', { name: '수입' });
    this.groupTabExpense = this.groupTabs.getByRole('tab', { name: '지출' });
    this.groupTabInvestment = this.groupTabs.getByRole('tab', { name: '투자' });

    this.subGroupTabs = page.getByTestId('subgroup-tabs');

    this.totalAmount = page.getByTestId('dashboard-total');
    this.periodCompare = page.getByTestId('period-compare');
    this.trendChart = page.getByTestId('trend-chart');
    this.categoryDonut = page.getByTestId('category-donut');
    this.categoryDonutBack = page.getByTestId('category-donut-back');
    this.emptyState = page.getByTestId('dashboard-empty');

    this.comparePeriodButton = page.getByTestId('compare-period-button');
    this.comparePeriodLabel = page.getByTestId('compare-period-label');
    this.comparePickerSheet = page.getByTestId('compare-picker-sheet');
    this.compareSummary = page.getByTestId('compare-summary');
    this.compareDelta = page.getByTestId('compare-delta');
    this.compareDeltaEmoji = page.getByTestId('compare-delta-emoji');
    this.compareCategoryButton = page.getByTestId('compare-category-button');
    this.compareCategorySheet = page.getByTestId('compare-category-sheet');
    this.compareCategorySearch = page.getByTestId('compare-category-search');
    this.compareCategoryApply = page.getByTestId('compare-category-apply');
    this.compareCategoryClear = page.getByTestId('compare-category-clear');
    this.compareSummaryCaption = page.getByTestId('compare-summary-caption');
    this.donutCategoryButton = page.getByTestId('donut-category-button');
    this.meterPercent = page.getByTestId('meter-percent');
    this.budgetProgress = page.getByTestId('budget-progress');
    this.budgetProgressBar = page.getByTestId('budget-progress-bar');
    this.budgetProgressBudget = page.getByTestId('budget-progress-budget');
    this.budgetProgressPace = page.getByTestId('budget-progress-pace');
    this.budgetProgressStatus = page.getByTestId('budget-progress-status');
    this.budgetProgressDaily = page.getByTestId('budget-progress-daily');
    this.budgetProgressUnbudgeted = page.getByTestId('budget-progress-unbudgeted');
    this.budgetProgressRows = page.locator('li[data-testid^="budget-progress-row-"]');
    this.budgetProgressToggle = page.getByTestId('budget-progress-toggle');
    this.budgetProgressOverCount = page.getByTestId('budget-progress-over-count');
    this.meterIncome = page.getByTestId('meter-income');
    this.meterExpense = page.getByTestId('meter-expense');
    this.meterStatus = page.getByTestId('meter-status');
    this.recentEntries = page.getByTestId('recent-entries');
    this.recentEntriesAll = page.getByTestId('recent-entries-all');
    this.upcomingIncome = page.getByTestId('upcoming-income');
    this.upcomingIncomeCashflow = page.getByTestId('upcoming-income-cashflow');
    this.meterUpcomingIncome = page.getByTestId('meter-upcoming-income');

    this.compareTargetMedian = page.getByTestId('compare-target-median');
    this.compareUnavailable = page.getByTestId('compare-unavailable');
    this.compareAiAnalysis = page.getByTestId('compare-ai-analysis');
    this.compareAiSummary = page.getByTestId('compare-ai-summary');
    this.compareAiSummaryCard = page.getByTestId('compare-ai-summary-card');
    this.compareAiSummaryRetry = page.getByTestId('compare-ai-summary-retry');
    this.compareAiSummaryOverall = page.getByTestId('compare-ai-summary-overall');

    this.medianCompare = page.getByTestId('median-compare');

    this.recentPhotosSection = page.getByTestId('recent-photos');
    this.monthlySummarySection = page.getByTestId('monthly-summary');
  }

  async goto() {
    await this.page.goto('/');
  }
}
