import { expect } from '@playwright/test';
import dayjs from 'dayjs';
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

test.describe('현금흐름 — 날짜 고르기', () => {
  const today = () => dayjs().startOf('day');
  const key = (d: dayjs.Dayjs) => d.format('YYYY-MM-DD');
  /** 처음 보이는 날: 3개월 뒤 하루 전 */
  const defaultDay = () => today().add(3, 'month').subtract(1, 'day');

  test('날짜 시트에서 날짜를 고르면 결론과 근거가 그날 기준으로 바뀌고 새로고침해도 남는다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashflowSettings(coupleId, {
      balanceAnchor: { amount: 1000000, date: daysFromNow(0).toISOString() },
    });
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 300000,
      description: '이사비',
      date: daysFromNow(10).toISOString(),
    });
    await seedPrediction(coupleId, uid, {
      type: 'income',
      amount: 2000000,
      description: '보너스',
      date: daysFromNow(40).toISOString(),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();
    await expect(forecast.dateButton).toHaveAttribute('data-date', key(defaultDay()));
    await expect(forecast.endBalance).toHaveText('2,700,000원');

    const picked = key(today().add(20, 'day'));
    await forecast.openDateSheet();
    await expect(forecast.dateSheetBalance).toContainText('2,700,000원');
    // 시트를 닫지 않고 날짜를 옮겨 가며 견줄 수 있다
    await forecast.pickDate(key(today().add(5, 'day')));
    await expect(forecast.dateSheetBalance).toContainText('1,000,000원');
    await forecast.pickDate(picked);
    await expect(forecast.dateSheetBalance).toContainText('700,000원');
    await forecast.closeDateSheet();

    await expect(forecast.dateButton).toHaveAttribute('data-date', picked);
    await expect(forecast.endBalance).toHaveText('700,000원');
    await expect(forecast.breakdown('inflow')).toContainText('0원');
    await expect(forecast.breakdown('outflow')).toContainText('-300,000원');
    await expect(page).toHaveURL(new RegExp(`date=${picked}`));
    // 고른 날 뒤의 계획도 목록에서 사라지지 않는다
    await expect(forecast.itemsOf('plan')).toHaveCount(2);

    await page.reload();
    await expect(forecast.dateButton).toHaveAttribute('data-date', picked);
    await expect(forecast.endBalance).toHaveText('700,000원');
  });

  test('바로가기로 이번 달 말, 급여 전날, 3개월 뒤를 고른다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    // 모레가 급여일 — 전날(내일)은 늘 오늘 뒤다
    const payday = today().add(2, 'day');
    await seedCashbookCategory(coupleId, {
      group: 'income',
      subGroup: 'regular_income',
      name: '정기급여',
      icon: 'wallet',
      recurrence: {
        enabled: true,
        kind: 'dayOfMonth',
        dayOfMonth: payday.date(),
        expectedAmount: 3000000,
      },
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();
    await forecast.openDateSheet();

    await expect(forecast.shortcut('payday')).toContainText('정기급여 전날');
    await forecast.shortcut('payday').click();
    await expect(forecast.dateButton).toHaveAttribute('data-date', key(payday.subtract(1, 'day')));

    const monthEnd = today().endOf('month').startOf('day');
    if (monthEnd.isAfter(today(), 'day')) {
      await forecast.shortcut('monthEnd').click();
      await expect(forecast.dateButton).toHaveAttribute('data-date', key(monthEnd));
    } else {
      await expect(forecast.shortcut('monthEnd')).toHaveCount(0);
    }

    await forecast.shortcut('default').click();
    await expect(forecast.dateButton).toHaveAttribute('data-date', key(defaultDay()));
    await forecast.closeDateSheet();
    // 기본 날짜면 주소에 쿼리를 남기지 않는다
    await expect(page).not.toHaveURL(/date=/);
  });

  test('월별 카드를 누르면 그 달 말일이 골라진다', async ({ authedContext }) => {
    const { page } = authedContext;
    const forecast = new ForecastPage(page);
    await forecast.goto();

    const month = forecast.month(monthKey(nextMonth()));
    await month.click();
    await expect(month).toHaveAttribute('aria-pressed', 'true');
    await expect(forecast.dateButton).toHaveAttribute(
      'data-date',
      key(dayjs(nextMonth()).endOf('month'))
    );
  });

  test('월별 카드 줄만 옆으로 넘어가고 페이지는 옆으로 밀리지 않는다', async ({
    authedContext,
  }) => {
    const { page } = authedContext;
    const forecast = new ForecastPage(page);
    await forecast.goto();

    const pageOverflow = () =>
      page.evaluate(() => {
        const root = document.scrollingElement!;
        return root.scrollWidth - root.clientWidth;
      });
    expect(await pageOverflow()).toBe(0);

    await forecast.monthStrip.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    await expect(forecast.months.last()).toBeInViewport();
    expect(await pageOverflow()).toBe(0);
  });

  test('3개월 넘은 날을 고르면 그 사이 계획이 반영되고 어림 안내가 뜬다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashflowSettings(coupleId, {
      balanceAnchor: { amount: 1000000, date: daysFromNow(0).toISOString() },
    });
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 400000,
      description: '여름휴가',
      date: today().add(6, 'month').hour(12).toISOString(),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();
    await expect(forecast.endBalance).toHaveText('1,000,000원');
    await expect(forecast.farNotice).toHaveCount(0);
    await expect(forecast.itemsOf('plan')).toContainText('여름휴가');

    await forecast.openDateSheet();
    await forecast.pickDate(key(today().add(1, 'year').subtract(1, 'day')));
    await forecast.closeDateSheet();
    await expect(forecast.endBalance).toHaveText('600,000원');
    await expect(forecast.farNotice).toBeVisible();
  });

  test('가까운 날을 골라도 그 뒤의 가장 빠듯한 날을 알려 준다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashflowSettings(coupleId, {
      balanceAnchor: { amount: 1000000, date: daysFromNow(0).toISOString() },
    });
    await seedPrediction(coupleId, uid, {
      type: 'expense',
      amount: 900000,
      description: '큰 지출',
      date: daysFromNow(30).toISOString(),
    });

    await page.goto(`/inner/cashbook/cashflow?date=${key(today().add(3, 'day'))}`);
    const forecast = new ForecastPage(page);
    await expect(forecast.endBalance).toHaveText('1,000,000원');
    await expect(forecast.lowest).toContainText('100,000원');
  });

  test('범위 밖이거나 틀린 날짜 쿼리는 기본 날짜로 본다', async ({ authedContext }) => {
    const { page } = authedContext;
    const forecast = new ForecastPage(page);
    for (const bad of [key(today().subtract(1, 'day')), key(today().add(2, 'year')), 'abc']) {
      await page.goto(`/inner/cashbook/cashflow?date=${bad}`);
      await expect(forecast.dateButton).toHaveAttribute('data-date', key(defaultDay()));
    }
  });

  test('잔액 기준일이 지난해면 연도까지 적는다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    const anchor = today().subtract(1, 'year').endOf('year').hour(12);
    await seedCashflowSettings(coupleId, {
      balanceAnchor: { amount: 1000000, date: anchor.toISOString() },
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();
    await expect(forecast.summary).toContainText(`${anchor.year()}년 12월 31일에 입력한 잔액 기준`);
  });

  test('이번 달 예산을 다 썼으면 이번 달 변동 지출은 최근 3개월 평균으로 잡는다', async ({
    authedContext,
  }) => {
    test.skip(today().isSame(today().endOf('month'), 'day'), '말일에는 이번 달 남은 날이 없다');
    const { page, uid, coupleId } = authedContext;
    const foodId = await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'variable_common',
      name: '식비',
      icon: 'Utensils',
    });
    const planId = await seedAnnualPlan(coupleId, today().year(), uid);
    await seedAnnualPlanItem(coupleId, planId, {
      categoryId: foodId,
      group: 'expense',
      subGroup: 'variable_common',
      monthlyAmounts: Array.from({ length: 12 }, () => 300000),
    });
    // 이번 달 예산보다 더 썼다
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 350000,
      category: '식비',
      date: daysFromNow(0).toISOString(),
    });
    // 지난달에 하루 10,000원꼴(3개월 월평균 = 10,000원 × 이번 달 날짜 수)
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 30000 * today().daysInMonth(),
      category: '식비',
      date: today().startOf('month').subtract(5, 'day').hour(12).toISOString(),
    });

    const forecast = new ForecastPage(page);
    await forecast.goto();

    const left = today().daysInMonth() - today().date();
    const month = forecast.month(today().format('YYYY-MM')).getByTestId('forecast-month-variable');
    await expect(month).toContainText(`${(10000 * left).toLocaleString('ko-KR')}원`);
    await expect(month).toContainText('최근 3개월 평균');
    // 다음 달은 그대로 예산
    const next = forecast.month(monthKey(nextMonth())).getByTestId('forecast-month-variable');
    await expect(next).toContainText('300,000원');
    await expect(next).toContainText('예산');
  });
});
