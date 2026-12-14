import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { listCashbookEntries, seedCashbookEntry, seedDefaultCategories } from '../helpers/emulator';
import { CashbookPage } from '../page-objects/CashbookPage';

// docs/pages/inner/cashbook-split.md

// 오늘 정오 — 현재 달 조건을 만족하면서 타임존 경계를 피한다
function todayNoonISO(): string {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12, 0, 0).toISOString();
}

async function seedCostco(coupleId: string, uid: string): Promise<string> {
  return seedCashbookEntry(coupleId, uid, {
    type: 'expense',
    amount: 140000,
    category: '식비',
    description: '코스트코',
    date: todayNoonISO(),
  });
}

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
});
