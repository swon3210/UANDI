import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import {
  deleteCashbookEntry,
  listCashbookEntries,
  seedCashbookEntry,
  seedDefaultCategories,
} from '../helpers/emulator';
import { CashbookPage } from '../page-objects/CashbookPage';

const fixture = (name: string) => path.join(__dirname, '../fixtures/files', name);

// docs/pages/inner/cashbook-split.md

// 오늘 정오 — 현재 달 조건을 만족하면서 타임존 경계를 피한다
function todayNoonISO(): string {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12, 0, 0).toISOString();
}

async function seedCostco(
  coupleId: string,
  uid: string,
  overrides: { amount?: number; description?: string; category?: string } = {}
): Promise<string> {
  return seedCashbookEntry(coupleId, uid, {
    type: 'expense',
    amount: overrides.amount ?? 140000,
    category: overrides.category ?? '식비',
    description: overrides.description ?? '코스트코',
    date: todayNoonISO(),
  });
}

// 1x1 PNG — 목(USE_AI_MOCK)은 사진 내용과 상관없이 정해진 품목을 돌려준다:
// 식비 불고기 38,000 · 연어 34,000 · 우유 20,000 / 소비 키친타월 26,000 · 세제 22,000 (합계 140,000)
const RECEIPT_PNG = {
  name: 'receipt.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64'
  ),
};

test.describe('가계부 내역 나누기', () => {
  test.describe('내역 나누기', () => {
    test('내역을 두 카테고리로 나누면 원본이 사라지고 두 건이 생긴다', async ({
      authedContext,
    }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);

      // 처음에는 원래 금액 전부가 원래 카테고리에 남아 있다
      await expect(cashbook.splitRemainderAmount).toContainText('140,000');

      await cashbook.fillSplitRow(0, '소비', 48000);
      await expect(cashbook.splitRemainderAmount).toContainText('92,000');
      await expect(cashbook.splitSubmit).toHaveText('2건으로 나누기');
      await cashbook.splitSubmit.click();

      await expect(cashbook.splitSheet).toBeHidden();
      await expect(cashbook.entryCard(entryId)).toHaveCount(0);

      await expect
        .poll(async () =>
          (await listCashbookEntries(coupleId))
            .map((e) => `${e.category}:${e.amount}:${e.description}`)
            .sort()
        )
        .toEqual(['소비:48000:코스트코', '식비:92000:코스트코']);

      // 두 건은 원래 금액을 적어 둔 같은 묶음이다
      const entries = await listCashbookEntries(coupleId);
      expect(entries[0].splitGroup?.total).toBe(140000);
      expect(entries[0].splitGroup?.id).toBeTruthy();
      expect(entries[1].splitGroup).toEqual(entries[0].splitGroup);
    });

    test('나눈 내역 카드에는 나눔 배지가 보인다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const splitGroup = { id: 'group-1', total: 140000 };
      const partId = await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 92000,
        category: '식비',
        description: '코스트코',
        date: todayNoonISO(),
        splitGroup,
      });
      const plainId = await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 5000,
        category: '교통',
        date: todayNoonISO(),
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      await expect(cashbook.entryCard(partId).getByTestId('entry-split-badge')).toBeVisible();
      await expect(cashbook.entryCard(plainId)).toBeVisible();
      await expect(cashbook.entryCard(plainId).getByTestId('entry-split-badge')).toHaveCount(0);
    });

    test('추가한 줄을 지우면 남는 금액이 원래대로 돌아온다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);

      await cashbook.fillSplitRow(0, '소비', 48000);
      await cashbook.splitAddRow.click();
      await cashbook.fillSplitRow(1, '여행', 20000);
      await expect(cashbook.splitRemainderAmount).toContainText('72,000');
      await expect(cashbook.splitSubmit).toHaveText('3건으로 나누기');

      await cashbook.splitRows.nth(1).getByTestId('split-row-remove').click();
      await expect(cashbook.splitRows).toHaveCount(1);
      await expect(cashbook.splitRemainderAmount).toContainText('92,000');
    });
  });

  test.describe('그 사이 바뀐 내역', () => {
    test('시트를 연 사이 내역이 지워졌으면 나누지 않고 알린다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.fillSplitRow(0, '소비', 48000);

      // 짝꿍이 다른 기기에서 같은 내역을 지웠다
      await deleteCashbookEntry(coupleId, entryId);
      await cashbook.splitSubmit.click();

      await expect(page.getByText('그 사이 내역이 바뀌었거나 삭제됐어요')).toBeVisible();
      // 없는 원본에 대해 조각이 생기지 않는다
      expect(await listCashbookEntries(coupleId)).toEqual([]);
      await expect(cashbook.entryCard(entryId)).toHaveCount(0);
    });
  });

  test.describe('유효성 검사', () => {
    test('추가 줄의 금액이 원래 금액 이상이면 나누기 버튼이 비활성화된다', async ({
      authedContext,
    }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);

      await cashbook.fillSplitRow(0, '소비', 140000);
      await expect(cashbook.splitSubmit).toBeDisabled();
      await expect(page.getByTestId('split-over-message')).toBeVisible();

      await cashbook.splitRows.nth(0).getByTestId('split-row-amount').fill('48000');
      await expect(page.getByTestId('split-over-message')).toHaveCount(0);
      await expect(cashbook.splitSubmit).toBeEnabled();
    });

    test('추가 줄의 카테고리를 고르지 않으면 나누기 버튼이 비활성화된다', async ({
      authedContext,
    }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);

      await expect(cashbook.splitSubmit).toBeDisabled();
      await cashbook.splitRows.nth(0).getByTestId('split-row-amount').fill('48000');
      await expect(cashbook.splitSubmit).toBeDisabled();
    });

    test('다른 줄에서 고른 카테고리는 다시 고를 수 없다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);

      await cashbook.openSplitRowCategory(0);
      // 남는 금액 줄이 쓰는 원래 카테고리는 고를 수 없고, 수입 카테고리는 나오지 않는다
      await expect(page.getByRole('option', { name: '식비', exact: true })).toBeDisabled();
      await expect(page.getByRole('option', { name: '소비', exact: true })).toBeEnabled();
      await expect(page.getByRole('option', { name: '정기급여', exact: true })).toHaveCount(0);
    });

    test('자동 기록 내역에는 나누기 버튼이 없다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const month = todayNoonISO().slice(0, 7);
      const autoId = await seedCashbookEntry(coupleId, uid, {
        id: `recurrence-cat-rent-${month}`,
        type: 'expense',
        amount: 800000,
        category: '월세',
        date: todayNoonISO(),
        autoRecord: { categoryId: 'cat-rent', month },
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.entryCard(autoId).click();

      await expect(page.getByTestId('entry-form-sheet')).toBeVisible();
      await expect(cashbook.splitButton).toHaveCount(0);
    });
  });

  test.describe('다시 올린 카드 내역', () => {
    test('나눈 내역과 같은 결제를 AI로 다시 읽으면 중복 의심으로 표시된다', async ({
      authedContext,
    }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      // AI 목 응답(오늘 · 식비 · 김치찌개 · 9,000원)과 같은 결제를 6,000 + 3,000으로 나눠 둔 상태
      const splitGroup = { id: 'group-1', total: 9000 };
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 6000,
        category: '식비',
        description: '김치찌개',
        date: new Date().toISOString(),
        splitGroup,
      });
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 3000,
        category: '소비',
        description: '김치찌개',
        date: new Date().toISOString(),
        splitGroup,
      });

      await page.goto('/overlay/quick-add');
      await page.getByTestId('ai-parse-input').fill('점심 김치찌개 9000원');
      await page.getByTestId('ai-parse-submit').click();

      await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('parsed-entry-duplicate-badge')).toBeVisible();
      await expect(page.getByTestId('parsed-entry-card').first()).toHaveAttribute(
        'data-selected',
        'false'
      );
      await expect(page.getByTestId('ai-bulk-confirm')).toBeDisabled();
    });
  });

  test.describe('영수증으로 채우기', () => {
    test('영수증을 올리면 카테고리별 금액과 품목이 채워진다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.attachSplitReceipt(RECEIPT_PNG);

      await expect(cashbook.splitItems).toHaveCount(5, { timeout: 30000 });
      await expect(cashbook.splitRows).toHaveCount(1);
      await expect(cashbook.splitRows.nth(0).getByTestId('split-row-category')).toContainText(
        '소비'
      );
      await expect(cashbook.splitRows.nth(0).getByTestId('split-row-amount')).toHaveValue('48,000');
      await expect(cashbook.splitRemainderAmount).toContainText('92,000');
      // 품목은 자기 카테고리 줄 아래에 놓인다
      await expect(cashbook.splitRows.nth(0).getByTestId('split-item')).toHaveCount(2);
      await expect(cashbook.splitItem('키친타월')).toContainText('26,000');
      await expect(page.getByTestId('split-receipt-mismatch')).toHaveCount(0);
      await expect(cashbook.splitSubmit).toHaveText('2건으로 나누기');
    });

    test('품목을 다른 카테고리로 옮기면 두 줄의 금액이 함께 바뀐다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.attachSplitReceipt(RECEIPT_PNG);
      await expect(cashbook.splitItems).toHaveCount(5, { timeout: 30000 });

      // 우유(20,000)를 식비 → 소비로
      await cashbook.moveSplitItem('우유', '소비');
      await expect(cashbook.splitRows.nth(0).getByTestId('split-row-amount')).toHaveValue('68,000');
      await expect(cashbook.splitRemainderAmount).toContainText('72,000');
      await expect(cashbook.splitRows.nth(0).getByTestId('split-item')).toHaveCount(3);

      // 연어(34,000)를 줄이 없는 여행으로 → 새 줄이 생긴다
      await cashbook.moveSplitItem('연어', '여행');
      await expect(cashbook.splitRows).toHaveCount(2);
      await expect(cashbook.splitRows.nth(1).getByTestId('split-row-category')).toContainText(
        '여행'
      );
      await expect(cashbook.splitRows.nth(1).getByTestId('split-row-amount')).toHaveValue('34,000');
      await expect(cashbook.splitRemainderAmount).toContainText('38,000');
      await expect(cashbook.splitSubmit).toHaveText('3건으로 나누기');
    });

    test('품목을 모두 옮긴 줄은 사라진다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.attachSplitReceipt(RECEIPT_PNG);
      await expect(cashbook.splitItems).toHaveCount(5, { timeout: 30000 });

      await cashbook.moveSplitItem('키친타월', '여행');
      await cashbook.moveSplitItem('세제', '여행');

      await expect(cashbook.splitRows).toHaveCount(1);
      await expect(cashbook.splitRows.nth(0).getByTestId('split-row-category')).toContainText(
        '여행'
      );
      await expect(cashbook.splitRows.nth(0).getByTestId('split-row-amount')).toHaveValue('48,000');
      await expect(cashbook.splitRemainderAmount).toContainText('92,000');
    });

    test('영수증으로 채운 뒤 나누면 채워진 금액대로 저장된다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.attachSplitReceipt(RECEIPT_PNG);
      await expect(cashbook.splitItems).toHaveCount(5, { timeout: 30000 });
      await cashbook.splitSubmit.click();

      await expect(cashbook.splitSheet).toBeHidden();
      await expect
        .poll(async () =>
          (await listCashbookEntries(coupleId)).map((e) => `${e.category}:${e.amount}`).sort()
        )
        .toEqual(['소비:48000', '식비:92000']);
    });
  });

  test.describe('영수증 품목과 내역 카테고리가 겹치지 않을 때', () => {
    test('가장 큰 카테고리가 첫 줄로 올라와 바로 나눌 수 있다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      // 목 품목은 식비 92,000 · 소비 48,000 — 내역 카테고리(여행)와 하나도 겹치지 않는다
      const entryId = await seedCostco(coupleId, uid, { category: '여행' });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.attachSplitReceipt(RECEIPT_PNG);

      await expect(cashbook.splitItems).toHaveCount(5, { timeout: 30000 });
      await expect(page.getByTestId('split-remainder-category')).toContainText('식비');
      await expect(cashbook.splitRemainderAmount).toContainText('92,000');
      await expect(cashbook.splitRows).toHaveCount(1);
      await expect(cashbook.splitRows.nth(0).getByTestId('split-row-amount')).toHaveValue('48,000');
      await expect(cashbook.splitSubmit).toHaveText('2건으로 나누기');
      await cashbook.splitSubmit.click();

      await expect
        .poll(async () =>
          (await listCashbookEntries(coupleId)).map((e) => `${e.category}:${e.amount}`).sort()
        )
        .toEqual(['소비:48000', '식비:92000']);
    });
  });

  test.describe('영수증 예외', () => {
    test('영수증 합계가 내역 금액과 다르면 차액 안내가 보이고 남는 금액에 반영된다', async ({
      authedContext,
    }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      // 목 영수증 합계는 140,000 — 내역은 150,000
      const entryId = await seedCostco(coupleId, uid, { amount: 150000 });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.attachSplitReceipt(RECEIPT_PNG);
      await expect(cashbook.splitItems).toHaveCount(5, { timeout: 30000 });

      const notice = page.getByTestId('split-receipt-mismatch');
      await expect(notice).toContainText('140,000');
      await expect(notice).toContainText('150,000');
      // 소비 48,000을 뺀 나머지 102,000(식비 품목 92,000 + 차액 10,000)
      await expect(cashbook.splitRemainderAmount).toContainText('102,000');
      await expect(cashbook.splitSubmit).toBeEnabled();
    });

    // 목: 메모에 '해외직구'가 있으면 USD 영수증($50 — 식비 $20·$15·$5, 소비 $6·$4)
    test('외화 영수증은 내역 금액에 비례해 환산해서 채운다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid, {
        amount: 70000,
        description: '해외직구 아이허브',
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.attachSplitReceipt(RECEIPT_PNG);
      await expect(cashbook.splitItems).toHaveCount(5, { timeout: 30000 });

      // $50 → 70,000원: 소비 $10 = 14,000원, 남는 금액(식비 $40) = 56,000원
      await expect(page.getByTestId('split-receipt-converted')).toContainText('USD');
      await expect(page.getByTestId('split-receipt-mismatch')).toHaveCount(0);
      await expect(cashbook.splitRemainderAmount).toContainText('56,000');
      await expect(cashbook.splitItems.filter({ hasText: '8,400' })).toHaveCount(1);
      await expect(cashbook.splitSubmit).toBeEnabled();
    });

    test('스크린샷 여러 장을 한 번에 올려 채울 수 있다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.attachSplitReceipt([
        { ...RECEIPT_PNG, name: 'order-1.png' },
        { ...RECEIPT_PNG, name: 'order-2.png' },
        { ...RECEIPT_PNG, name: 'order-3.png' },
      ]);

      // 여러 장이어도 한 번의 결제로 읽어 한 벌의 품목으로 채운다
      await expect(cashbook.splitItems).toHaveCount(5, { timeout: 30000 });
      await expect(cashbook.splitRemainderAmount).toContainText('92,000');
      await expect(cashbook.splitSubmit).toHaveText('2건으로 나누기');
    });

    test('사진을 10장 넘게 고르면 읽지 않고 알려 준다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.fillSplitRow(0, '소비', 48000);
      await cashbook.attachSplitReceipt(
        Array.from({ length: 11 }, (_, i) => ({ ...RECEIPT_PNG, name: `order-${i}.png` }))
      );

      await expect(page.getByText('사진은 한 번에 10장까지 올릴 수 있어요')).toBeVisible();
      await expect(cashbook.splitItems).toHaveCount(0);
      await expect(cashbook.splitRows.nth(0).getByTestId('split-row-amount')).toHaveValue('48,000');
    });

    test('영수증에서 품목을 찾지 못하면 입력해 둔 줄이 그대로 남는다', async ({
      authedContext,
    }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCostco(coupleId, uid, { description: '코스트코 내역없음' });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.openSplit(entryId);
      await cashbook.fillSplitRow(0, '소비', 48000);
      await cashbook.attachSplitReceipt(RECEIPT_PNG);

      await expect(page.getByText('사진에서 품목을 찾지 못했어요')).toBeVisible({
        timeout: 30000,
      });
      await expect(cashbook.splitItems).toHaveCount(0);
      await expect(cashbook.splitRows.nth(0).getByTestId('split-row-amount')).toHaveValue('48,000');
      await expect(cashbook.splitRemainderAmount).toContainText('92,000');
    });
  });

  // 3단계: 올릴 때 나눌 영수증을 따로 붙이기. 미리보기 동작은 빠른 추가 페이지에서 검증한다.
  // mock: 글의 '코스트코' 줄 → 코스트코 140,000원(식비), 둘째 줄 → 택시 15,000원(교통).
  // 나눌 영수증으로 표시한 사진 → 품목 5개(합계 140,000). 금액이 같은 내역이 한 건이면 그 내역에 붙는다.
  test.describe('올릴 때 나눌 영수증 붙이기', () => {
    /** 사진을 올린 뒤, 썸네일 아래 버튼으로 "나누기"(나눌 영수증)로 바꾼다. from = 이미 올려 둔 첨부 수 */
    async function attachReceipts(page: Page, count = 1, from = 0) {
      await page
        .getByTestId('ai-parse-file-input')
        .setInputFiles(
          Array.from({ length: count }, (_, i) => ({ ...RECEIPT_PNG, name: `receipt-${i}.png` }))
        );
      for (let i = from; i < from + count; i++) {
        await page.getByTestId(`ai-parse-thumbnail-purpose-${i}`).click();
        await page.getByTestId('attachment-purpose-receipt').click();
        await expect(page.getByTestId(`ai-parse-thumbnail-${i}`)).toHaveAttribute(
          'data-purpose',
          'receipt'
        );
      }
    }

    async function uploadStatementWithReceipt(page: Page, text = '코스트코\n택시') {
      await page.goto('/overlay/quick-add');
      await attachReceipts(page);
      await page.getByTestId('ai-parse-input').fill(text);
      await page.getByTestId('ai-parse-submit').click();
      await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible({ timeout: 30000 });
      return page.getByTestId('parsed-entry-card').filter({ hasText: '코스트코' });
    }

    test('나눌 영수증을 따로 올리면 금액이 같은 내역이 나눠진 카드로 보인다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const costco = await uploadStatementWithReceipt(page);

      await expect(page.getByTestId('parsed-entry-card')).toHaveCount(2);
      // 한 카테고리로 저장되는 것처럼 보이지 않게: 제목은 결제처, 배지·조각 줄로 몇 건으로 저장되는지 알린다
      await expect(costco.getByTestId('parsed-entry-split-badge')).toHaveText('2건으로 나눠 저장');
      await expect(costco.getByTestId('parsed-entry-title')).toContainText('코스트코');
      await expect(costco).toContainText('140,000');
      const parts = costco.getByTestId('parsed-entry-split');
      await expect(parts.getByTestId('parsed-entry-split-reason')).toHaveText(
        '올린 영수증을 보고 카테고리별로 나눴어요'
      );
      await expect(parts.getByTestId('parsed-entry-split-sum')).toContainText('2건 합계 140,000');
      await expect(parts.getByTestId('parsed-entry-split-part')).toHaveCount(2);
      await expect(parts).toContainText('식비 92,000');
      await expect(parts).toContainText('소비 48,000');
      await expect(page.getByTestId('ai-bulk-split-banner')).toBeVisible();
      await expect(page.getByTestId('ai-bulk-receipt-pick')).toHaveCount(0);
      // 나눠진 카드는 조각 수만큼 센다(택시 1 + 코스트코 2)
      await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('3건 추가');
    });

    test('올린 사진을 "나누기"로 바꾸면 내역으로 읽히지 않고 나눌 영수증으로 쓰인다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await page.goto('/overlay/quick-add');
      await page
        .getByTestId('ai-parse-file-input')
        .setInputFiles([{ ...RECEIPT_PNG, name: 'card-statement.png' }]);
      // 올린 사진은 기본으로 내역으로 읽는다
      await expect(page.getByTestId('ai-parse-thumbnail-0')).toHaveAttribute(
        'data-purpose',
        'entries'
      );
      await expect(page.getByTestId('ai-parse-thumbnail-purpose-0')).toHaveText('결제 내역');
      await expect(page.getByTestId('ai-parse-purpose-hint')).toContainText('‘영수증’으로 바꿔');
      // 긴 주문 내역 3장 — 한 결제
      await attachReceipts(page, 3, 1);
      await expect(page.getByTestId('ai-parse-thumbnail-purpose-1')).toHaveText('영수증');

      await page.getByTestId('ai-parse-input').fill('코스트코');
      await page.getByTestId('ai-parse-submit').click();
      await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible({ timeout: 30000 });
      // 글 1줄 + 내역 첨부 1장 = 내역 2건. 영수증 3장은 내역을 만들지 않는다
      await expect(page.getByTestId('parsed-entry-card')).toHaveCount(2);
      await expect(
        page
          .getByTestId('parsed-entry-card')
          .filter({ hasText: '코스트코' })
          .getByTestId('parsed-entry-split-badge')
      ).toBeVisible();
    });

    test('첨부 버튼은 묻지 않고 바로 파일 선택을 열고, 용도는 올린 뒤에 메뉴로 되돌릴 수 있다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await page.goto('/overlay/quick-add');

      const chooser = page.waitForEvent('filechooser');
      await page.getByTestId('ai-parse-attach').click();
      await (await chooser).setFiles(RECEIPT_PNG);
      await expect(page.getByTestId('attach-purpose-sheet')).toHaveCount(0);

      const thumbnail = page.getByTestId('ai-parse-thumbnail-0');
      const toggle = page.getByTestId('ai-parse-thumbnail-purpose-0');
      await expect(thumbnail).toHaveAttribute('data-purpose', 'entries');
      await toggle.click();
      // 메뉴가 두 용도를 설명과 함께 보여 준다
      await expect(page.getByTestId('attachment-purpose-entries')).toContainText(
        '카드·계좌 결제 내역'
      );
      await expect(page.getByTestId('attachment-purpose-receipt')).toContainText(
        '영수증·주문 상세'
      );
      await page.getByTestId('attachment-purpose-receipt').click();
      await expect(thumbnail).toHaveAttribute('data-purpose', 'receipt');
      await toggle.click();
      await page.getByTestId('attachment-purpose-entries').click();
      await expect(thumbnail).toHaveAttribute('data-purpose', 'entries');
    });

    test('영수증으로 고른 사진·PDF 페이지는 합쳐서 10장까지다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await page.goto('/overlay/quick-add');
      // 첨부는 10개까지라, 사진 9장 + 2쪽짜리 PDF로 10장을 넘긴다(PDF는 페이지 수로 센다)
      await attachReceipts(page, 9);
      await page.getByTestId('ai-parse-file-input').setInputFiles(fixture('order-2pages.pdf'));
      await page.getByTestId('ai-parse-thumbnail-purpose-9').click();
      await page.getByTestId('attachment-purpose-receipt').click();
      await expect(
        page.getByText('품목별로 나눌 사진·PDF는 합쳐서 10장까지 고를 수 있어요')
      ).toBeVisible();
      await expect(page.getByTestId('ai-parse-thumbnail-9')).toHaveAttribute(
        'data-purpose',
        'entries'
      );
    });

    test('나눌 영수증만 올리면 보내지 않고 알려 준다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await page.goto('/overlay/quick-add');
      await attachReceipts(page);
      // 보내기 전에 먼저 알린다
      await expect(page.getByTestId('ai-parse-receipt-needs-entries')).toContainText(
        '영수증으로 나눌 결제가 필요해요'
      );
      await page.getByTestId('ai-parse-submit').click();
      await expect(page.getByText('내역을 읽을 글이나 사진도 함께 올려 주세요')).toBeVisible();
      await expect(page.getByTestId('ai-bulk-preview-sheet')).toHaveCount(0);
      // 올린 영수증은 그대로 남는다
      await expect(page.getByTestId('ai-parse-thumbnail-0')).toHaveAttribute(
        'data-purpose',
        'receipt'
      );
    });

    test('금액이 같은 내역이 여럿이면 고르게 하고, 고른 내역만 나눈다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const costco = await uploadStatementWithReceipt(page, '코스트코 양재\n코스트코 광명');

      await expect(costco).toHaveCount(2);
      const pick = page.getByTestId('ai-bulk-receipt-pick');
      await expect(pick).toContainText('140,000');
      await expect(page.getByTestId('parsed-entry-split-badge')).toHaveCount(0);
      await expect(page.getByTestId('parsed-entry-receipt-apply')).toHaveCount(2);

      await costco.nth(1).getByTestId('parsed-entry-receipt-apply').click();
      await expect(pick).toHaveCount(0);
      await expect(page.getByTestId('parsed-entry-receipt-apply')).toHaveCount(0);
      await expect(costco.nth(1).getByTestId('parsed-entry-split')).toContainText('소비 48,000');
      await expect(costco.nth(0).getByTestId('parsed-entry-split-badge')).toHaveCount(0);
      await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('3건 추가');
    });

    test('쓰지 않기를 누르면 영수증 없이 그대로 추가된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await uploadStatementWithReceipt(page, '코스트코 양재\n코스트코 광명');

      await page.getByTestId('ai-bulk-receipt-dismiss').click();
      await expect(page.getByTestId('ai-bulk-receipt-pick')).toHaveCount(0);
      await expect(page.getByTestId('parsed-entry-receipt-apply')).toHaveCount(0);
      // 보통 카드로 돌아가 손으로 나누는 줄이 다시 보인다
      await expect(page.getByTestId('parsed-entry-split-start')).toHaveCount(2);
      await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('2건 추가');
    });

    test('나눠진 카드를 추가하면 조각마다 내역이 저장되고 같은 묶음이 된다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await uploadStatementWithReceipt(page);
      await page.getByTestId('ai-bulk-confirm').click();

      await expect
        .poll(async () =>
          (await listCashbookEntries(coupleId)).map((e) => `${e.category}:${e.amount}`).sort()
        )
        .toEqual(['교통:15000', '소비:48000', '식비:92000']);
      const split = (await listCashbookEntries(coupleId)).filter((e) => e.splitGroup);
      expect(split).toHaveLength(2);
      expect(split.every((e) => e.description === '코스트코')).toBe(true);
      expect(split.every((e) => e.splitGroup?.total === 140000)).toBe(true);
      expect(new Set(split.map((e) => e.splitGroup?.id)).size).toBe(1);
    });

    test('조각 줄을 눌러 품목을 옮기면 카드의 조각이 바뀐다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const costco = await uploadStatementWithReceipt(page);

      await costco.getByTestId('parsed-entry-split').click();
      const cashbook = new CashbookPage(page);
      await expect(cashbook.splitItems).toHaveCount(5);
      // 이미 영수증으로 채운 상태라 영수증 버튼은 없다
      await expect(page.getByTestId('split-receipt-attach')).toHaveCount(0);
      await cashbook.moveSplitItem('우유', '소비');
      await expect(cashbook.splitSubmit).toHaveText('적용');
      await cashbook.splitSubmit.click();
      await expect(cashbook.splitSheet).toBeHidden();

      const parts = costco.getByTestId('parsed-entry-split');
      await expect(parts).toContainText('식비 72,000');
      await expect(parts).toContainText('소비 68,000');

      // 다시 열면 옮긴 상태 그대로다
      await parts.click();
      await expect(cashbook.splitRows.nth(0).getByTestId('split-item')).toHaveCount(3);
    });

    test('나누지 않기를 누르면 내역 한 건으로 추가된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const costco = await uploadStatementWithReceipt(page);

      await costco.getByTestId('parsed-entry-split').click();
      await page.getByTestId('split-unsplit').click();
      await expect(page.getByTestId('split-entry-sheet')).toBeHidden();
      await expect(costco.getByTestId('parsed-entry-split-badge')).toHaveCount(0);
      await expect(page.getByTestId('ai-bulk-split-banner')).toHaveCount(0);
      await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('2건 추가');
      await page.getByTestId('ai-bulk-confirm').click();

      await expect
        .poll(async () =>
          (await listCashbookEntries(coupleId)).map((e) => `${e.category}:${e.amount}`).sort()
        )
        .toEqual(['교통:15000', '식비:140000']);
      expect((await listCashbookEntries(coupleId)).some((e) => e.splitGroup)).toBe(false);
    });
  });

  // 추가 시점에 나누기: 영수증을 같이 올리지 않은 내역도 저장 전에 나눌 수 있다.
  // 글 한 줄은 목에서 내역 1건(김치찌개 9,000원 · 식비)으로 읽힌다.
  test.describe('추가하기 전에 나누기', () => {
    async function openPreviewSplit(page: Page) {
      await page.goto('/overlay/quick-add');
      await page.getByTestId('ai-parse-input').fill('김치찌개 9000');
      await page.getByTestId('ai-parse-submit').click();
      await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible({ timeout: 30000 });
      const card = page.getByTestId('parsed-entry-card');
      await card.click();
      await page.getByTestId('entry-form-split').click();
      await expect(page.getByTestId('split-entry-sheet')).toBeVisible();
      return card;
    }

    test('미리보기 카드의 수정 폼에서 나누면 조각마다 저장된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const card = await openPreviewSplit(page);

      const cashbook = new CashbookPage(page);
      await expect(cashbook.splitRemainderAmount).toContainText('9,000');
      // 아직 나누지 않은 내역이라 [나누지 않기]는 없다
      await expect(page.getByTestId('split-unsplit')).toHaveCount(0);
      await cashbook.fillSplitRow(0, '소비', 3000);
      await expect(cashbook.splitSubmit).toHaveText('적용');
      await cashbook.splitSubmit.click();
      await expect(cashbook.splitSheet).toBeHidden();

      const parts = card.getByTestId('parsed-entry-split');
      await expect(parts).toContainText('식비 6,000');
      await expect(parts).toContainText('소비 3,000');
      await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('2건 추가');
      await page.getByTestId('ai-bulk-confirm').click();

      await expect
        .poll(async () =>
          (await listCashbookEntries(coupleId)).map((e) => `${e.category}:${e.amount}`).sort()
        )
        .toEqual(['소비:3000', '식비:6000']);
      const entries = await listCashbookEntries(coupleId);
      expect(entries.every((e) => e.splitGroup?.total === 9000)).toBe(true);
    });

    test('카드의 [여러 카테고리로 나누기]로 바로 나누기 시트를 연다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await page.goto('/overlay/quick-add');
      await page.getByTestId('ai-parse-input').fill('김치찌개 9000');
      await page.getByTestId('ai-parse-submit').click();
      const card = page.getByTestId('parsed-entry-card');
      await expect(card).toBeVisible({ timeout: 30000 });

      await card.getByTestId('parsed-entry-split-start').click();
      const cashbook = new CashbookPage(page);
      await expect(cashbook.splitSheet).toBeVisible();
      await cashbook.fillSplitRow(0, '소비', 3000);
      await cashbook.splitSubmit.click();

      // 나눈 뒤에는 조각 줄이 그 자리를 대신한다
      await expect(card.getByTestId('parsed-entry-split')).toContainText('소비 3,000');
      await expect(card.getByTestId('parsed-entry-split-start')).toHaveCount(0);

      // 추가에서 빼면 나누기 줄도 사라진다
      await card.getByTestId('parsed-entry-split').click();
      await page.getByTestId('split-unsplit').click();
      await expect(card.getByTestId('parsed-entry-split-start')).toBeVisible();
      await card.getByTestId('parsed-entry-toggle').click();
      await expect(card.getByTestId('parsed-entry-split-start')).toHaveCount(0);
    });

    test('나누기 시트에서 영수증을 올려 채울 수 있다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await openPreviewSplit(page);

      const cashbook = new CashbookPage(page);
      await cashbook.attachSplitReceipt(RECEIPT_PNG);
      // 목 품목 5개(합계 140,000)가 채워진다 — 금액이 다른 영수증이라 차액 안내가 뜬다
      await expect(cashbook.splitItems).toHaveCount(5, { timeout: 30000 });
      await expect(page.getByTestId('split-receipt-mismatch')).toBeVisible();
    });
  });
});
