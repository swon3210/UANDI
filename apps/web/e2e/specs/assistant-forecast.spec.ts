import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import {
  getCashflowBalanceAnchor,
  listPredictions,
  seedCashbookCategory,
  seedCashflowSettings,
  seedPrediction,
} from '../helpers/emulator';
import { AssistantPage } from '../page-objects/AssistantPage';
import { ForecastPage } from '../page-objects/ForecastPage';

/**
 * 말랑이로 앞으로의 돈(계획·잔액)을 넣고 묻는다 — docs/pages/inner/cashbook-forecast.md 「말랑이」.
 * AI는 USE_AI_MOCK 목이 답한다(신호 표는 명세의 「E2E」).
 */

/** 오늘에서 n일 뒤 정오(타임존 경계를 피한다). */
function daysFromNow(n: number): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12, 0, 0);
}

/** 목이 읽는 "M월 D일" */
function monthDay(date: Date): string {
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function ymd(date: Date): string {
  const p = (v: number) => String(v).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

async function seedPlanCategories(coupleId: string) {
  await seedCashbookCategory(coupleId, {
    group: 'income',
    subGroup: 'irregular_income',
    name: '상여',
    icon: 'gift',
  });
  await seedCashbookCategory(coupleId, {
    group: 'expense',
    subGroup: 'variable_common',
    name: '여행',
    icon: 'airplane',
  });
}

test.describe('말랑이 — 계획', () => {
  test('말로 계획을 넣으면 반영 전/후를 보여 주고, 넣기를 누르면 계획이 저장된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedPlanCategories(coupleId);
    const date = daysFromNow(20);

    const assistant = new AssistantPage(page);
    await assistant.goto();
    await assistant.send(`${monthDay(date)}에 보너스 200만원 들어올 계획이야`);

    const card = assistant.forecastProposal;
    await expect(card).toHaveAttribute('data-mode', 'addPlan');
    await expect(card).toHaveAttribute('data-status', 'pending');
    await expect(card.getByTestId('forecast-proposal-plan')).toContainText('보너스');
    await expect(card.getByTestId('forecast-proposal-plan')).toContainText('2,000,000원');
    // 잔액이 없어 순변화로 보여 준다: 반영 후 기간 끝에 200만원 늘어난다
    await expect(card.getByTestId('forecast-proposal-end')).toContainText('2,000,000원');
    await expect(card.getByTestId('forecast-proposal-chart')).toBeVisible();
    expect(await listPredictions(coupleId)).toHaveLength(0);

    await assistant.confirmIn(card).click();
    await expect(card).toHaveAttribute('data-status', 'done');

    await expect.poll(async () => (await listPredictions(coupleId)).length).toBe(1);
    const [saved] = await listPredictions(coupleId);
    expect(saved).toMatchObject({
      source: 'calendar',
      status: 'predicted',
      type: 'income',
      amount: 2000000,
      category: '상여',
      description: '보너스',
    });

    // 끝난 카드의 [현금흐름 보기]로 가면 목록에 보인다
    await card.getByTestId('forecast-proposal-open').click();
    const forecast = new ForecastPage(page);
    await expect(forecast.summary).toBeVisible();
    await expect(forecast.itemsOf('plan')).toHaveCount(1);
    await expect(forecast.itemsOf('plan')).toContainText('보너스');
  });

  test('계획 금액을 말로 바꾼다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedPlanCategories(coupleId);
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 300000,
      category: '여행',
      description: '제주 여행',
      date: daysFromNow(15).toISOString(),
    });

    const assistant = new AssistantPage(page);
    await assistant.goto();
    await assistant.send('제주 여행 계획 50만원으로 바꿔줘');

    const card = assistant.forecastProposal;
    await expect(card).toHaveAttribute('data-mode', 'updatePlan');
    await expect(card.getByTestId('forecast-proposal-plan')).toContainText('300,000원');
    await expect(card.getByTestId('forecast-proposal-plan')).toContainText('500,000원');

    await assistant.confirmIn(card).click();
    await expect(card).toHaveAttribute('data-status', 'done');
    await expect.poll(async () => (await listPredictions(coupleId))[0]?.amount).toBe(500000);
  });

  test('계획을 말로 지운다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedPlanCategories(coupleId);
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 300000,
      category: '여행',
      description: '제주 여행',
      date: daysFromNow(15).toISOString(),
    });

    const assistant = new AssistantPage(page);
    await assistant.goto();
    await assistant.send('제주 여행 계획 지워줘');

    const card = assistant.forecastProposal;
    await expect(card).toHaveAttribute('data-mode', 'removePlan');
    await expect(card.getByTestId('forecast-proposal-plan')).toContainText('제주 여행');

    await assistant.confirmIn(card).click();
    await expect(card).toHaveAttribute('data-status', 'done');
    await expect.poll(async () => (await listPredictions(coupleId)).length).toBe(0);
  });

  test('없는 계획을 지우라고 하면 카드 없이 못 찾았다고 답한다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedPlanCategories(coupleId);

    const assistant = new AssistantPage(page);
    await assistant.goto();
    await assistant.send('제주 여행 계획 지워줘');

    await expect(assistant.lastAssistantMessage()).toContainText('제주 여행');
    await expect(assistant.lastAssistantMessage()).toContainText('찾지 못했어요');
    await expect(page.getByTestId('forecast-proposal-card')).toHaveCount(0);
  });

  test('지난 날짜는 계획으로 넣지 않는다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedPlanCategories(coupleId);
    // 목은 "M월 D일"을 오늘 이후 가장 가까운 날로 읽으므로, 지난 날짜는 연도까지 적는다
    const past = daysFromNow(-3);

    const assistant = new AssistantPage(page);
    await assistant.goto();
    await assistant.send(`${ymd(past)}에 여행 30만원 나갈 계획이야`);

    await expect(assistant.lastAssistantMessage()).toContainText('지난 날짜');
    await expect(page.getByTestId('forecast-proposal-card')).toHaveCount(0);
    expect(await listPredictions(coupleId)).toHaveLength(0);
  });
});

test.describe('말랑이 — 잔액', () => {
  test('말로 잔액을 맞추면 기준점이 저장된다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;

    const assistant = new AssistantPage(page);
    await assistant.goto();
    await assistant.send('잔액 520만원으로 맞춰줘');

    const card = assistant.forecastProposal;
    await expect(card).toHaveAttribute('data-mode', 'balance');
    await expect(card).toContainText('5,200,000원');

    await assistant.confirmIn(card).click();
    await expect(card).toHaveAttribute('data-status', 'done');
    await expect.poll(async () => (await getCashflowBalanceAnchor(coupleId))?.amount).toBe(5200000);
  });

  test('잔액을 물으면 계산한 금액으로 답하고 자세히 보기가 현금흐름으로 간다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashflowSettings(coupleId, {
      balanceAnchor: { amount: 1000000, date: daysFromNow(0).toISOString(), updatedBy: uid },
    });
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 300000,
      category: '여행',
      description: '제주 여행',
      date: daysFromNow(10).toISOString(),
    });

    const assistant = new AssistantPage(page);
    await assistant.goto();
    await assistant.send('앞으로 잔액 얼마 남아?');

    await expect(assistant.lastAssistantMessage()).toContainText('700,000원');
    await assistant.detailsLink.click();
    await page.waitForURL(/\/inner\/cashbook\/cashflow/);
  });
});

test('현금흐름 화면에서 말랑이로 가고 뒤로가기로 돌아온다', async ({ authedContext }) => {
  const { page, uid, coupleId } = authedContext;
  await page.setViewportSize({ width: 390, height: 844 });
  for (let i = 1; i <= 12; i++) {
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 10000 * i,
      category: '여행',
      description: `계획 ${i}`,
      date: daysFromNow(i * 5).toISOString(),
    });
  }
  const forecast = new ForecastPage(page);
  await forecast.goto();

  // 목록이 길어도 늘 보이게 화면 아래에 떠 있고, 무엇이 열리는지 문구로 알려 준다
  await expect(forecast.items).toHaveCount(12);
  await expect(forecast.askAssistant).toBeInViewport({ ratio: 1 });
  await expect(forecast.askAssistant).toHaveText('말랑이에게 계획 말하기');

  // 끝까지 내리면 마지막 항목이 버튼에 가리지 않는다
  await forecast.items.last().scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect
    .poll(async () => {
      const last = (await forecast.items.last().boundingBox())!;
      const fab = (await forecast.askAssistant.boundingBox())!;
      return last.y + last.height <= fab.y;
    })
    .toBe(true);

  await forecast.askAssistant.click();
  await page.waitForURL(/\/inner\/cashbook\/assistant/);
  const assistant = new AssistantPage(page);
  await expect(assistant.root).toBeVisible();

  await assistant.backButton.click();
  await page.waitForURL(/\/inner\/cashbook\/cashflow/);
  await expect(forecast.summary).toBeVisible();
});
