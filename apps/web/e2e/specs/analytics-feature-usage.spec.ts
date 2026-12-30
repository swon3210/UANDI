import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { expectUsedFeatures, recordedEvents, usedFeatures } from '../helpers/analytics';
import {
  seedAnnualPlan,
  seedAnnualPlanItem,
  seedCashbookCategory,
  seedCashbookEntry,
  seedDefaultCategories,
  seedPrediction,
} from '../helpers/emulator';
import { AnnualPlanItemsPage } from '../page-objects/AnnualPlanItemsPage';
import { AssistantPage } from '../page-objects/AssistantPage';
import { CashbookCategoriesPage } from '../page-objects/CashbookCategoriesPage';
import { CashbookPage } from '../page-objects/CashbookPage';
import { ForecastPage } from '../page-objects/ForecastPage';

// 기능 사용 분석(feature_used). 명세: docs/09-analytics.md 「feature_used」

// 이용 기록 보내기에 동의한 사용자만 이벤트를 보낸다(analytics-consent.spec.ts)
test.use({ seedAnalyticsConsent: true });

// 오늘 정오 — 현재 달 조건을 만족하면서 타임존 경계를 피한다
function todayNoonISO(): string {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12, 0, 0).toISOString();
}

test.describe('기능 사용 분석 — 내역 화면', () => {
  test('내역을 추가하면 entries_added 와 함께 entry_add 를 남긴다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.addEntry({
      type: '지출',
      amount: 45000,
      category: '식비',
      description: '마트 장보기',
    });

    await expectUsedFeatures(page, ['entry_add:screen']);
    const events = await recordedEvents(page);
    expect(events.filter((e) => e.name === 'entries_added')).toEqual([
      { name: 'entries_added', params: { source: 'history', count: 1 } },
    ]);
    // 가계부 내용은 어떤 이벤트에도 들어가지 않는다
    expect(JSON.stringify(events)).not.toMatch(/45000|식비|마트/);
  });

  test('달력 보기는 남기고, 수정·삭제·필터 같은 관리 동작은 남기지 않는다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const entryId = await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 45000,
      category: '식비',
      date: todayNoonISO(),
    });
    const cashbook = new CashbookPage(page);
    await cashbook.goto();

    await cashbook.openFilter();
    await cashbook.typeFilter('expense').click();
    await cashbook.applyFilter();

    await cashbook.entryCard(entryId).click();
    await cashbook.amountInput.fill('60000');
    await cashbook.saveButton.click();
    await expect(cashbook.entryCard(entryId).getByText('-60,000원')).toBeVisible();

    await cashbook.entryCard(entryId).click();
    await cashbook.deleteButton.click();
    await page.getByTestId('confirm-accept').click();
    await expect(cashbook.entryCard(entryId)).toHaveCount(0);

    await cashbook.openCalendar();
    // 목록으로 돌아오는 것은 달력을 쓴 것이 아니다
    await cashbook.viewListTab.click();
    await expect(cashbook.calendar).toHaveCount(0);
    // 앞의 동작이 남았다면 달력보다 먼저 기록돼 있다
    await expectUsedFeatures(page, ['calendar_view:screen']);
  });

  test('예상 지출을 추가하면 prediction_review 만 남긴다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 700000,
      category: '월세',
      date: todayNoonISO(),
      source: 'calendar',
      status: 'predicted',
    });
    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.predictionConfirm.click();
    await expect(cashbook.predictionPrompt).toHaveCount(0);
    await expectUsedFeatures(page, ['prediction_review:screen']);
  });
});

test.describe('기능 사용 분석 — 그 밖의 화면', () => {
  test('카테고리 저장은 정기 발생이 바뀌었을 때만 recurrence 로 남긴다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const categories = new CashbookCategoriesPage(page);
    await categories.goto();
    await categories.selectTab('지출');

    // 정기 발생을 켜지 않은 고정 지출을 저장하는 것은 정기 발생을 쓴 것이 아니다
    await categories.openEdit('월세');
    await categories.detailsRow.click();
    await categories.descriptionInput.fill('매달 나가는 집세');
    await categories.saveButton.click();
    await expect(categories.sheet).toHaveCount(0);

    await categories.openEdit('월세');
    await categories.recurrenceRow.click();
    await categories.recurrenceSwitch.click();
    await categories.recurrenceDayInput.fill('25');
    await categories.saveButton.click();
    await expect(categories.recurrenceBadge('월세')).toBeVisible();
    await expectUsedFeatures(page, ['recurrence:screen']);
  });

  test('예산 항목을 고치면 budget 을 남긴다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    const planId = await seedAnnualPlan(coupleId, new Date().getFullYear(), uid);
    const categoryId = await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '월세',
      icon: 'house',
    });
    await seedAnnualPlanItem(coupleId, planId, {
      categoryId,
      group: 'expense',
      subGroup: 'fixed_expense',
      monthlyAmounts: Array(12).fill(800_000),
      inputMode: 'regular',
      baseMonthlyAmount: 800_000,
    });
    const items = new AnnualPlanItemsPage(page);
    await items.goto('expense');
    await items.editAmount('월세', 12_000_000);
    await expect(items.itemRowAmount('월세')).toContainText('1,200만원');
    await expectUsedFeatures(page, ['budget:screen']);
  });

  test('현금흐름의 잔액 저장과 계획 수정을 남긴다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const inFiveDays = new Date(todayNoonISO());
    inFiveDays.setDate(inFiveDays.getDate() + 5);
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 200000,
      category: '여행',
      description: '연말 여행',
      date: inFiveDays.toISOString(),
    });
    const forecast = new ForecastPage(page);
    await forecast.goto();
    await forecast.setBalance(1_000_000);
    await expectUsedFeatures(page, ['forecast_balance:screen']);

    await forecast.itemsOf('plan').click();
    await forecast.fillPlan({ amount: 250000 });
    await forecast.savePlan();
    await expectUsedFeatures(page, ['forecast_balance:screen', 'forecast_plan:screen']);
  });

  test('콕 찌르기를 보내면 nudge 를 남긴다', async ({ twoUserAuthedContext }) => {
    const { page } = twoUserAuthedContext;
    await page.goto('/inner/cashbook');
    await page.getByTestId('nudge-button').click();
    await page.getByTestId('nudge-submit').click();
    await expect(page.getByText('입력 요청을 보냈어요 🐹')).toBeVisible();
    await expectUsedFeatures(page, ['nudge:screen']);
  });
});

test.describe('기능 사용 분석 — 말랑이', () => {
  test('말랑이로 한 일은 via 가 assistant 이고, 되돌리기는 남기지 않는다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const assistant = new AssistantPage(page);
    await assistant.goto();

    await assistant.send('점심 김치찌개 9000원');
    await expect(assistant.savedCard).toBeVisible();
    await expectUsedFeatures(page, ['assistant_chat:assistant', 'entry_add:assistant']);

    await assistant.savedCard.getByTestId('saved-entries-undo').click();
    await expect(assistant.savedCard).toHaveAttribute('data-status', 'undone');
    expect(await usedFeatures(page)).toEqual(['assistant_chat:assistant', 'entry_add:assistant']);
    expect(JSON.stringify(await recordedEvents(page))).not.toMatch(/9000|김치찌개/);
  });

  test('확인 카드는 확인을 눌렀을 때만 남긴다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const assistant = new AssistantPage(page);
    await assistant.goto();

    await assistant.send('식비 예산 한 달에 50만원으로 해줘');
    await expect(assistant.budgetProposal).toHaveAttribute('data-status', 'pending');
    await expectUsedFeatures(page, ['assistant_chat:assistant']);
    await assistant.confirmIn(assistant.budgetProposal).click();
    await expectUsedFeatures(page, ['assistant_chat:assistant', 'budget:assistant']);

    await assistant.send('넷플릭스 매달 15일 17000원 등록해줘');
    await assistant.confirmIn(assistant.recurrenceProposal).click();
    await expect(assistant.recurrenceProposal).toHaveAttribute('data-status', 'done');

    await expectUsedFeatures(page, [
      'assistant_chat:assistant',
      'budget:assistant',
      'assistant_chat:assistant',
      'recurrence:assistant',
    ]);
  });
});
