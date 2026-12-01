import { expect, type Page } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import {
  clearEmulatorData,
  createTestUser,
  getCoupleCurrency,
  getUserCoupleId,
  listCategories,
  listEntries,
  seedCashbookEntry,
  seedDefaultCategories,
  seedUserDocument,
  setCoupleCurrency,
} from '../helpers/emulator';
import { CashbookPage } from '../page-objects/CashbookPage';

// 다통화 (docs/11-multi-currency.md) — 커플 통화의 최소 단위 정수로 저장하고, 표시·입력은 주 단위로 한다.
// 기존(currency 없음 = KRW) 화면은 다른 가계부 스펙이 회귀를 잡는다.

const SETTINGS_PATH = '/inner/cashbook/settings';

async function signIn(page: Page, email: string, password: string) {
  await page.waitForFunction(
    () => typeof (window as any).__signInWithEmailAndPassword === 'function',
    { timeout: 10000 }
  );
  await page.evaluate(
    async ({ email, password }) => {
      const w = window as any;
      await w.__signInWithEmailAndPassword(w.__auth, email, password);
    },
    { email, password }
  );
}

test.describe('다통화 — USD 커플', () => {
  test('소수 금액을 입력하면 센트 단위로 저장되고 달러로 표시된다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await setCoupleCurrency(coupleId, 'USD');

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await cashbook.addEntry({ type: '지출', amount: 12.5, category: '식비' });

    const card = page.locator('[data-testid^="entry-card-"]').first();
    await expect(card.getByText('-$12.50')).toBeVisible();
    // 요약 카드는 지출과 "수입 − 지출"이 모두 -$12.50 이다
    await expect(cashbook.monthlySummary.getByText('-$12.50')).toHaveCount(2);
    await expect.poll(async () => (await listEntries(coupleId))[0]?.amount).toBe(1250);
  });

  test('저장된 센트 금액을 달러로 표시한다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await setCoupleCurrency(coupleId, 'USD');
    await seedCashbookEntry(coupleId, uid, { type: 'expense', amount: 123456, category: '식비' });

    const cashbook = new CashbookPage(page);
    await cashbook.goto();

    const card = page.locator('[data-testid^="entry-card-"]').first();
    await expect(card.getByText('-$1,234.56')).toBeVisible();
  });

  test('내역을 수정하는 폼은 저장된 센트를 달러로 채워 보여준다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await setCoupleCurrency(coupleId, 'USD');
    await seedCashbookEntry(coupleId, uid, { type: 'expense', amount: 1250, category: '식비' });

    const cashbook = new CashbookPage(page);
    await cashbook.goto();
    await page.locator('[data-testid^="entry-card-"]').first().click();

    await expect(cashbook.amountInput).toHaveValue('12.5');
  });
});

test.describe('다통화 — 가계부 설정의 통화', () => {
  test('내역이 없으면 통화를 바꿀 수 있다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;

    await page.goto(SETTINGS_PATH);
    const row = page.getByTestId('currency-setting-row');
    await expect(row).toContainText('KRW');
    await row.click();

    const sheet = page.getByTestId('currency-picker-sheet');
    await sheet.getByTestId('currency-option-USD').click();
    await sheet.getByTestId('currency-picker-confirm').click();

    await expect(row).toContainText('USD');
    await expect.poll(() => getCoupleCurrency(coupleId)).toBe('USD');
  });

  test('내역이 있으면 통화를 바꿀 수 없고 이유를 안내한다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await seedCashbookEntry(coupleId, uid, { type: 'expense', amount: 5000, category: '식비' });

    await page.goto(SETTINGS_PATH);
    const row = page.getByTestId('currency-setting-row');
    await expect(row).toBeDisabled();
    await expect(page.getByTestId('currency-locked-hint')).toBeVisible();
  });
});

test.describe('다통화 — 온보딩', () => {
  const EMAIL = 'currency-onboarding@test.com';
  const PASSWORD = 'testpassword123';

  test.beforeEach(async ({ context }) => {
    await clearEmulatorData();
    await context.clearCookies();
  });

  test('한국어로 새 커플을 만들면 통화를 묻지 않고 KRW 로 만든다', async ({ page }) => {
    const uid = await createTestUser(EMAIL, PASSWORD);
    await seedUserDocument(uid, EMAIL, null, { displayName: '세진' });

    await page.goto('/onboarding');
    await signIn(page, EMAIL, PASSWORD);
    await page.getByTestId('choice-create').click();

    await expect(page.getByTestId('invite-code')).toBeVisible();
    await expect(page.getByTestId('currency-picker-sheet')).toHaveCount(0);
    const coupleId = await getUserCoupleId(uid);
    expect(await getCoupleCurrency(coupleId!)).toBe('KRW');
    const names = (await listCategories(coupleId!)).map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(['정기급여', '식비']));
  });

  test('영어로 새 커플을 만들면 통화를 고른 뒤 그 통화로 만든다', async ({ page }) => {
    const uid = await createTestUser(EMAIL, PASSWORD);
    await seedUserDocument(uid, EMAIL, null, { displayName: 'Sejin', locale: 'en' });

    await page.goto('/onboarding');
    await page
      .context()
      .addCookies([{ name: 'uandi-locale', value: 'en', url: new URL(page.url()).origin }]);
    await page.reload();
    await signIn(page, EMAIL, PASSWORD);
    await page.getByTestId('choice-create').click();

    const sheet = page.getByTestId('currency-picker-sheet');
    await expect(sheet).toBeVisible();
    await sheet.getByTestId('currency-option-EUR').click();
    await sheet.getByTestId('currency-picker-confirm').click();

    await expect(page.getByTestId('invite-code')).toBeVisible();
    await expect.poll(async () => getCoupleCurrency((await getUserCoupleId(uid))!)).toBe('EUR');

    // 기본 카테고리도 영어 세트로 깔린다 (docs/10-i18n.md 「기본 카테고리」)
    const names = (await listCategories((await getUserCoupleId(uid))!)).map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(['Salary', 'Rent', 'Food', 'Transport']));
    expect(names).not.toContain('식비');
  });
});
