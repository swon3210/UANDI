import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import {
  getCashflowBalanceAnchor,
  listPredictions,
  seedAnnualPlan,
  seedAnnualPlanItem,
  seedCashbookCategory,
  seedCashbookEntry,
  seedCashflowSettings,
  seedPrediction,
} from '../helpers/emulator';
import { AssistantPage } from '../page-objects/AssistantPage';
import { ForecastPage } from '../page-objects/ForecastPage';

// 현금흐름 — 앞으로의 돈. 명세: docs/pages/inner/cashbook-forecast.md

/** 오늘에서 n일 뒤 정오(타임존 경계를 피한다). */
function daysFromNow(n: number): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12, 0, 0);
}

function ymd(date: Date): string {
  const p = (v: number) => String(v).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

function monthKey(date: Date): string {
  return ymd(date).slice(0, 7);
}

function nextMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 1, 12);
}

test.describe('현금흐름 — 결론 카드와 잔액', () => {
  test('잔액이 없으면 순변화 모드로 열리고, 계획 지출만큼 줄어든다고 보여 준다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 300000,
      category: '여행',
      description: '제주 여행',
      date: daysFromNow(10).toISOString(),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();

    await expect(forecast.todayBalance).toHaveCount(0);
    await expect(forecast.endBalance).toHaveText('300,000원');
    await expect(forecast.summary).toContainText('줄어요');
    await expect(forecast.balanceButton).toHaveText('실제 잔액 입력');
    // 일별 그래프는 두지 않는다 — 결론 카드가 이미 답한다
    await expect(page.getByTestId('forecast-chart')).toHaveCount(0);
  });

  test('잔액을 넣으면 오늘 예상 잔액과 기간 끝 잔액이 바뀌고 기준점이 저장된다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 300000,
      category: '여행',
      description: '제주 여행',
      date: daysFromNow(10).toISOString(),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();
    await forecast.setBalance(2000000);

    await expect(forecast.todayBalance).toHaveText('2,000,000원');
    await expect(forecast.endBalance).toHaveText('1,700,000원');
    await expect(forecast.summary).toContainText('남아요');
    await expect(forecast.balanceButton).toHaveText('실제 잔액 입력');

    await expect
      .poll(async () => (await getCashflowBalanceAnchor(coupleId))?.amount ?? null)
      .toBe(2000000);
  });

  test('기준일 다음 날부터 기록한 내역이 오늘 예상 잔액에 더해진다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashflowSettings(coupleId, {
      balanceAnchor: { amount: 1000000, date: daysFromNow(-5).toISOString() },
    });
    // 기준일 당일 내역은 이미 기준 잔액에 들어 있다
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 999,
      date: daysFromNow(-5).toISOString(),
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 100000,
      date: daysFromNow(-3).toISOString(),
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'income',
      amount: 20000,
      date: daysFromNow(0).toISOString(),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();

    await expect(forecast.todayBalance).toHaveText('920,000원');
  });

  test('예전 설정(시작 잔액·기준 날짜)을 기준점으로 읽는다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    // 예전 정의: 기준 날짜 "시작" 시점의 현금 → 그날 적은 내역도 더한다
    await seedCashflowSettings(coupleId, {
      initialCash: 1000000,
      initialDate: daysFromNow(0).toISOString(),
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 50000,
      date: daysFromNow(0).toISOString(),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();

    await expect(forecast.todayBalance).toHaveText('950,000원');
  });

  test('기준점이 60일 넘었으면 다시 입력하라는 안내가 뜬다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedCashflowSettings(coupleId, {
      balanceAnchor: { amount: 500000, date: daysFromNow(-90).toISOString() },
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();

    await expect(forecast.staleNotice).toBeVisible();
    await expect(forecast.staleNotice).toContainText('90일');
  });

  test('잔액이 모자라는 날이 있으면 최저점 줄이 모자라요로 바뀐다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashflowSettings(coupleId, {
      balanceAnchor: { amount: 100000, date: daysFromNow(0).toISOString() },
    });
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 300000,
      description: '큰 지출',
      date: daysFromNow(5).toISOString(),
    });
    await seedPrediction(coupleId, uid, {
      type: 'income',
      amount: 1000000,
      description: '보너스',
      date: daysFromNow(20).toISOString(),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();

    await expect(forecast.lowest).toContainText('200,000원');
    await expect(forecast.lowest).toContainText('모자라요');
    await expect(forecast.endBalance).toHaveText('800,000원');
  });
});

test.describe('현금흐름 — 월별 요약', () => {
  test('카드가 화면 끝에 붙지 않고 다른 카드와 같은 좌우 여백에 맞춰 멈춘다', async ({
    authedContext,
  }) => {
    const { page } = authedContext;
    await page.setViewportSize({ width: 390, height: 844 });
    const forecast = new ForecastPage(page);
    await forecast.goto();

    const summary = (await forecast.summary.boundingBox())!;
    const left = async (index: number) =>
      Math.round((await forecast.months.nth(index).boundingBox())!.x);

    // 처음 열었을 때: 첫 카드 왼쪽 = 결론 카드 왼쪽
    await expect.poll(() => left(0)).toBe(Math.round(summary.x));

    // 조금 넘기면 두 번째 카드가 같은 자리에 멈춘다
    const second = await left(1);
    await forecast.monthStrip.evaluate(
      (el, by) => el.scrollBy({ left: by }),
      second - Math.round(summary.x) - 10
    );
    await expect.poll(() => left(1)).toBe(Math.round(summary.x));

    // 끝까지 넘기면 마지막 카드 오른쪽 = 결론 카드 오른쪽
    await forecast.monthStrip.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    await expect
      .poll(async () => {
        const box = (await forecast.months.last().boundingBox())!;
        return Math.round(box.x + box.width);
      })
      .toBe(Math.round(summary.x + summary.width));
  });
});

test.describe('현금흐름 — 계획', () => {
  test('말랑이에게 말해 넣은 계획이 다가오는 돈에 보이고 끝 잔액에 반영된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedCashbookCategory(coupleId, {
      group: 'income',
      subGroup: 'irregular_income',
      name: '상여',
      icon: 'gift',
    });
    await seedCashflowSettings(coupleId, {
      balanceAnchor: { amount: 1000000, date: daysFromNow(0).toISOString() },
    });
    const date = daysFromNow(20);

    const forecast = new ForecastPage(page);
    await forecast.goto();
    await expect(forecast.empty).toBeVisible();
    // 직접 적는 [+ 계획] 버튼은 없다. 계획을 넣는 입구는 말랑이 버튼 하나뿐이다
    await expect(page.getByTestId('forecast-add-plan')).toHaveCount(0);
    await expect(forecast.askAssistant).toHaveCount(1);
    await forecast.askAssistant.click();
    await page.waitForURL(/\/inner\/cashbook\/assistant/);

    const assistant = new AssistantPage(page);
    await assistant.send(
      `${date.getMonth() + 1}월 ${date.getDate()}일에 보너스 200만원 들어올 계획이야`
    );
    const card = assistant.forecastProposal;
    await assistant.confirmIn(card).click();
    await expect(card).toHaveAttribute('data-status', 'done');
    await assistant.backButton.click();
    await page.waitForURL(/\/inner\/cashbook\/cashflow/);

    const plan = forecast.itemsOf('plan');
    await expect(plan).toHaveCount(1);
    await expect(plan).toContainText('보너스');
    await expect(plan).toContainText('계획');
    await expect(plan).toContainText('+2,000,000원');
    await expect(plan).toHaveAttribute('data-date', ymd(date));
    await expect(forecast.endBalance).toHaveText('3,000,000원');

    await expect
      .poll(async () => (await listPredictions(coupleId)).map((p) => [p.source, p.description]))
      .toEqual([['calendar', '보너스']]);
  });

  test('계획을 눌러 금액을 고치고, 지운다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'variable_common',
      name: '선물',
      icon: 'Gift',
    });
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 200000,
      category: '선물',
      description: '연말 선물',
      date: daysFromNow(5).toISOString(),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();

    await forecast.itemsOf('plan').click();
    await expect(forecast.planSheet).toBeVisible();
    await expect(page.getByTestId('forecast-plan-name')).toHaveValue('연말 선물');
    await forecast.fillPlan({ amount: 250000 });
    await forecast.savePlan();
    await expect(forecast.itemsOf('plan')).toContainText('-250,000원');

    await forecast.itemsOf('plan').click();
    await page.getByTestId('forecast-plan-delete').click();
    await expect(forecast.planSheet).toBeHidden();
    await expect(forecast.itemsOf('plan')).toHaveCount(0);
    await expect(forecast.empty).toBeVisible();
    await expect.poll(async () => (await listPredictions(coupleId)).length).toBe(0);
  });
});

test.describe('현금흐름 — 정기 발생과 변동 지출', () => {
  test('정기 발생이 정기로 보이고, 이번 달에 이미 적었으면 이번 달 발생분은 빠진다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '월세',
      icon: 'Home',
      recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 28, expectedAmount: 500000 },
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 500000,
      category: '월세',
      date: daysFromNow(0).toISOString(),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();

    const rent = forecast.itemsOf('recurrence');
    await expect(rent.first()).toContainText('월세');
    await expect(rent.first()).toContainText('정기');
    await expect(rent.first()).toContainText('매월 28일');
    // 이번 달 발생분은 없고, 첫 발생은 다음 달 28일
    await expect(rent.first()).toHaveAttribute('data-date', `${monthKey(nextMonth())}-28`);
  });

  test('예산이 있으면 다음 달 변동 지출 예상이 정기 발생 카테고리를 뺀 예산이다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    const foodId = await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'variable_common',
      name: '식비',
      icon: 'Utensils',
    });
    const rentId = await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '월세',
      icon: 'Home',
      recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 28, expectedAmount: 500000 },
    });
    const planId = await seedAnnualPlan(coupleId, new Date().getFullYear(), uid);
    await seedAnnualPlanItem(coupleId, planId, {
      categoryId: foodId,
      group: 'expense',
      subGroup: 'variable_common',
      monthlyAmounts: Array.from({ length: 12 }, () => 300000),
    });
    await seedAnnualPlanItem(coupleId, planId, {
      categoryId: rentId,
      group: 'expense',
      subGroup: 'fixed_expense',
      monthlyAmounts: Array.from({ length: 12 }, () => 500000),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();

    const month = forecast.month(monthKey(nextMonth()));
    await expect(month.getByTestId('forecast-month-variable')).toContainText('300,000원');
    await expect(month.getByTestId('forecast-month-variable')).toContainText('예산');
  });
});
