import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import {
  seedDefaultCategories,
  seedCashbookCategory,
  seedCashbookEntry,
} from '../helpers/emulator';
import { CashbookPage } from '../page-objects/CashbookPage';

// 내역 화면의 달력 보기. 명세: docs/pages/inner/cashbook-calendar.md
// (현금흐름 화면의 cashflow-calendar.spec.ts 와는 다른 기능이다.)

const NOW = new Date();
const TODAY = NOW.getDate();
/** 이번 달 안에서 오늘이 아닌 지난(또는 같은 달의) 날 — 1일이 오늘이면 2일 */
const OTHER_DAY = TODAY === 1 ? 2 : 1;

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 이번 달 day 일의 정오(타임존 경계 회피) */
function thisMonth(day: number): Date {
  return new Date(NOW.getFullYear(), NOW.getMonth(), day, 12, 0, 0);
}

/** 지난달 day 일의 정오 */
function lastMonth(day: number): Date {
  return new Date(NOW.getFullYear(), NOW.getMonth() - 1, day, 12, 0, 0);
}

const TODAY_KEY = ymd(thisMonth(TODAY));
const OTHER_KEY = ymd(thisMonth(OTHER_DAY));

test.describe('가계부 내역 달력 보기', () => {
  test('달력을 누르면 날짜 격자가 보이고 새로고침해도 달력 보기가 유지된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await expect(cashbook.viewListTab).toHaveAttribute('aria-selected', 'true');

    await cashbook.openCalendar();
    await expect(cashbook.calendarDay(TODAY_KEY)).toBeVisible();
    // 달력 보기에서는 정렬 선택을 숨긴다
    await expect(cashbook.sortSelect).not.toBeVisible();

    await page.reload();
    await expect(cashbook.calendar).toBeVisible();
    await expect(cashbook.viewCalendarTab).toHaveAttribute('aria-selected', 'true');
  });

  test('날짜 칸에 그날의 지출·수입 합계가 줄인 금액으로 표시된다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    // 같은 날 지출 두 건(12,000 + 33,000 = 4.5만)과 수입 한 건(300만)
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 12000,
      category: '식비',
      date: thisMonth(OTHER_DAY).toISOString(),
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 33000,
      category: '교통',
      date: thisMonth(OTHER_DAY).toISOString(),
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'income',
      amount: 3000000,
      category: '정기급여',
      date: thisMonth(OTHER_DAY).toISOString(),
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 8000,
      category: '식비',
      date: thisMonth(TODAY).toISOString(),
    });

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.openCalendar();

    await expect(cashbook.calendarDayExpense(OTHER_KEY)).toHaveText('4.5만');
    await expect(cashbook.calendarDayIncome(OTHER_KEY)).toHaveText('300만');
    await expect(cashbook.calendarDayExpense(TODAY_KEY)).toHaveText('8,000');
    // 수입이 없는 날은 수입 줄을 그리지 않는다
    await expect(cashbook.calendarDayIncome(TODAY_KEY)).toHaveCount(0);
  });

  test('내역이 있는 날을 눌러도 그 날짜가 채워진 추가 시트가 바로 열린다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const otherId = await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 45000,
      category: '교통',
      date: thisMonth(OTHER_DAY).toISOString(),
    });

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.openCalendar();

    // 달력 보기에는 개별 내역을 그리지 않는다(목록 보기에서 본다)
    await expect(cashbook.entryCard(otherId)).toHaveCount(0);

    await cashbook.calendarDay(OTHER_KEY).click();
    await expect(page.getByTestId('entry-form-sheet')).toBeVisible();
    await expect(cashbook.dateInput).toHaveValue(OTHER_KEY);
    // 수정이 아니라 새 내역이다 — 금액이 비어 있다
    await expect(cashbook.amountInput).toHaveValue('');
  });

  test('날짜를 눌러 저장하면 그 날짜에 기록되고 칸 합계가 갱신된다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.openCalendar();

    await cashbook.calendarDay(OTHER_KEY).click();
    await expect(page.getByTestId('entry-form-sheet')).toBeVisible();
    await expect(cashbook.dateInput).toHaveValue(OTHER_KEY);

    await cashbook.amountInput.fill('25000');
    const chip = cashbook.categoryChip('식비');
    await chip.waitFor({ state: 'attached', timeout: 10000 });
    await chip.scrollIntoViewIfNeeded();
    await chip.click();
    await cashbook.saveButton.click();
    await expect(page.getByTestId('entry-form-sheet')).not.toBeVisible();

    await expect(cashbook.calendarDayExpense(OTHER_KEY)).toHaveText('2.5만');
    // 오늘 칸에는 기록되지 않는다
    await expect(cashbook.calendarDayExpense(TODAY_KEY)).toHaveCount(0);
  });

  test('카테고리 필터를 걸면 칸 합계가 그 카테고리만으로 바뀐다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 12000,
      category: '식비',
      date: thisMonth(TODAY).toISOString(),
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 33000,
      category: '교통',
      date: thisMonth(TODAY).toISOString(),
    });

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.openCalendar();
    await expect(cashbook.calendarDayExpense(TODAY_KEY)).toHaveText('4.5만');

    await cashbook.openFilter();
    await cashbook.typeFilter('expense').click();
    await cashbook.selectCategories('식비');
    await cashbook.applyFilter();

    await expect(cashbook.calendar).toBeVisible();
    await expect(cashbook.calendarDayExpense(TODAY_KEY)).toHaveText('1.2만');
  });

  test('이전 달로 옮기면 그 달 격자가 보이고 이번 달에서는 다음 달로 갈 수 없다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const lastKey = ymd(lastMonth(10));
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 70000,
      category: '식비',
      date: lastMonth(10).toISOString(),
    });

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.openCalendar();
    await expect(cashbook.nextMonthButton).toBeDisabled();

    await cashbook.prevMonthButton.click();
    await expect(cashbook.calendarDay(lastKey)).toBeVisible();
    await expect(cashbook.calendarDay(TODAY_KEY)).toHaveCount(0);
    await expect(cashbook.calendarDayExpense(lastKey)).toHaveText('7만');
  });

  test('기간이 최근 3개월일 때 달력으로 바꾸면 이번 달 월 보기로 바뀐다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.openFilter();
    await cashbook.periodPreset('last3Months').click();
    await cashbook.applyFilter();
    await expect(cashbook.prevMonthButton).not.toBeVisible();

    await cashbook.openCalendar();
    await expect(cashbook.prevMonthButton).toBeVisible();
    await expect(cashbook.periodLabel).toHaveText(`${NOW.getMonth() + 1}월`);
    await expect(cashbook.calendarDay(TODAY_KEY)).toBeVisible();
  });

  test('date 딥링크로 열면 그 날이 있는 달의 달력이 열리고 쿼리는 URL에서 지워진다', async ({
    authedContext,
  }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const targetKey = ymd(lastMonth(5));
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 15000,
      category: '식비',
      date: lastMonth(5).toISOString(),
    });

    await page.goto(`/inner/cashbook/history?date=${targetKey}`);
    const cashbook = new CashbookPage(page);

    await expect(cashbook.calendar).toBeVisible();
    await expect(cashbook.calendarDayExpense(targetKey)).toHaveText('1.5만');
    // 시트가 저절로 열리지는 않는다
    await expect(page.getByTestId('entry-form-sheet')).toHaveCount(0);
    await expect(page).toHaveURL(/\/inner\/cashbook\/history$/);
  });

  test('정기 발생 예정일 칸에 점이 보이고 합계에는 들어가지 않는다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedCashbookCategory(coupleId, {
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '월세',
      icon: 'house',
      recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: TODAY, expectedAmount: 500000 },
    });

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.openCalendar();

    await expect(cashbook.calendarDayUpcoming(TODAY_KEY)).toBeVisible();
    // 예정 금액은 실제 내역이 아니므로 칸 합계에 넣지 않는다
    await expect(cashbook.calendarDayExpense(TODAY_KEY)).toHaveCount(0);
  });
});
