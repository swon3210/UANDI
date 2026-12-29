import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import {
  seedDefaultCategories,
  seedCashbookCategory,
  seedCashbookEntry,
} from '../helpers/emulator';
import { CashbookPage } from '../page-objects/CashbookPage';

test.describe('가계부', () => {
  test.describe('메인 화면', () => {
    test('월별 요약 카드에 수입/지출/수입−지출이 표시된다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await seedCashbookEntry(coupleId, uid, {
        type: 'income',
        amount: 3000000,
        category: '정기급여',
      });
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 50000,
        category: '식비',
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      const summary = cashbook.monthlySummary;
      await expect(summary).toBeVisible();
      await expect(summary.getByText('+3,000,000원')).toBeVisible();
      await expect(summary.getByText('-50,000원')).toBeVisible();
      await expect(summary.getByText('수입 − 지출')).toBeVisible();
      await expect(summary.getByText('2,950,000원')).toBeVisible();
    });

    test('내역이 없을 때 빈 상태가 표시된다', async ({ authedContext }) => {
      const { page } = authedContext;

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      await expect(page.getByText('아직 내역이 없어요')).toBeVisible();
    });
  });

  test.describe('내역 추가', () => {
    test('지출 내역을 추가하면 목록에 표시된다', async ({ authedContext }) => {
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

      // 새로 추가된 항목 카드가 보여야 함
      const entryCards = page.locator('[data-testid^="entry-card-"]');
      await expect(entryCards.first()).toBeVisible();
      await expect(entryCards.first().getByText('식비')).toBeVisible();
      await expect(entryCards.first().getByText('-45,000원')).toBeVisible();
    });

    test('수입 내역을 추가하면 요약 카드에 반영된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      await cashbook.addEntry({
        type: '수입',
        amount: 3000000,
        category: '정기급여',
      });

      await expect(cashbook.monthlySummary.getByText('+3,000,000원')).toBeVisible();
    });

    test('내역 추가 폼이 열린 상태에서 뒤로가기를 누르면 폼만 닫히고 페이지에 머문다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      await cashbook.addButton.click();
      await expect(page.getByTestId('entry-form-sheet')).toBeVisible();

      // 뒤로가기 → 페이지 이동 대신 폼만 닫힌다.
      await page.goBack();
      await expect(page.getByTestId('entry-form-sheet')).not.toBeVisible();
      await expect(page).toHaveURL(/\/inner\/cashbook\/history$/);
    });
  });

  test.describe('날짜별 그룹', () => {
    test('날짜별 그룹 헤더가 표시된다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const today = new Date();
      const day15 = new Date(today.getFullYear(), today.getMonth(), 15);
      const day10 = new Date(today.getFullYear(), today.getMonth(), 10);

      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 10000,
        category: '식비',
        date: day15.toISOString(),
      });
      await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 20000,
        category: '교통',
        date: day10.toISOString(),
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      await expect(page.getByText(`${today.getMonth() + 1}월 15일`)).toBeVisible();
      await expect(page.getByText(`${today.getMonth() + 1}월 10일`)).toBeVisible();
    });
  });

  test.describe('유효성 검사', () => {
    test('금액이 입력되지 않으면 저장 버튼이 비활성화된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      await cashbook.addButton.click();
      await cashbook.sheet.waitFor({ state: 'visible' });

      // 카테고리만 선택, 금액 미입력
      await cashbook.categoryChip('식비').click();

      await expect(cashbook.saveButton).toBeDisabled();
    });
  });

  test.describe('카테고리', () => {
    test('탭 전환 시 카테고리 목록이 변경된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      await cashbook.addButton.click();
      await cashbook.sheet.waitFor({ state: 'visible' });

      // 기본 탭(지출)에서 식비 칩 표시
      await expect(cashbook.categoryChip('식비')).toBeVisible();

      // 수입 탭으로 전환
      await cashbook.typeTab('수입').click();
      await expect(cashbook.categoryChip('식비')).not.toBeVisible();
      await expect(cashbook.categoryChip('정기급여')).toBeVisible();
    });

    test('내역 추가 중 새 카테고리를 만들어 바로 사용할 수 있다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      await cashbook.addButton.click();
      await cashbook.sheet.waitFor({ state: 'visible' });

      await cashbook.amountInput.fill('15000');

      // "+ 카테고리 추가" 칩 클릭 → 카테고리 생성 시트가 열림
      await page.getByTestId('category-chip-add').click();
      const categorySheet = page.getByTestId('category-form-sheet');
      await categorySheet.waitFor({ state: 'visible' });

      await categorySheet.getByLabel('이름').fill('커피');
      await categorySheet.getByTestId('category-look-trigger').click();
      await categorySheet.getByTestId('icon-option-coffee').click();
      await categorySheet.getByRole('button', { name: '저장' }).click();

      // 새 카테고리가 칩 목록에 나타나고 자동 선택됨
      await expect(cashbook.categoryChip('커피')).toBeVisible();

      await cashbook.saveButton.click();

      const entryCards = page.locator('[data-testid^="entry-card-"]');
      await expect(entryCards.first()).toBeVisible();
      await expect(entryCards.first().getByText('커피')).toBeVisible();
    });
  });

  test.describe('내역 수정/삭제', () => {
    test('항목을 클릭해 수정하면 변경 사항이 반영된다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 45000,
        category: '식비',
        description: '마트',
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      // 항목 클릭으로 수정 시트 열기
      await cashbook.entryCard(entryId).click();
      await cashbook.sheet.waitFor({ state: 'visible' });

      // 금액 수정
      await cashbook.amountInput.clear();
      await cashbook.amountInput.fill('60000');
      await cashbook.saveButton.click();

      await expect(cashbook.entryCard(entryId).getByText('-60,000원')).toBeVisible();
    });

    test('금액은 입력하는 동안 천 단위 쉼표로 보인다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.addButton.click();
      await cashbook.sheet.waitFor({ state: 'visible' });

      await cashbook.amountInput.click();
      await page.keyboard.type('3000000');
      await expect(cashbook.amountInput).toHaveValue('3,000,000');

      await page.keyboard.press('Backspace');
      await expect(cashbook.amountInput).toHaveValue('300,000');
    });

    test('항목을 삭제하면 목록에서 사라진다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 30000,
        category: '교통',
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      await cashbook.entryCard(entryId).click();
      await cashbook.sheet.waitFor({ state: 'visible' });
      await cashbook.deleteButton.click();

      // 바로 지우지 않고 한 번 묻는다
      await expect(page.getByText('이 내역을 삭제할까요?')).toBeVisible();
      await page.getByTestId('confirm-accept').click();

      await expect(cashbook.entryCard(entryId)).not.toBeVisible();
    });

    test('삭제 확인에서 취소하면 내역과 수정 시트가 그대로 남는다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      const entryId = await seedCashbookEntry(coupleId, uid, {
        type: 'expense',
        amount: 30000,
        category: '교통',
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();

      await cashbook.entryCard(entryId).click();
      await cashbook.sheet.waitFor({ state: 'visible' });
      await cashbook.deleteButton.click();
      await page.getByTestId('confirm-cancel').click();

      await expect(page.getByTestId('confirm-dialog')).not.toBeVisible();
      await expect(page.getByRole('heading', { name: '내역 수정' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(cashbook.entryCard(entryId)).toBeVisible();
    });
  });

  test.describe('카테고리 계층 선택 (Phase 3)', () => {
    test('자식 chip을 선택하면 브레드크럼이 부모와 함께 표시된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      const sikbiId = await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '식비',
        icon: 'bowl_food',
        description: '부부가 함께한 장보기·외식·배달',
      });
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '외식',
        icon: 'fork_knife',
        parentCategoryId: sikbiId,
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.addButton.click();
      await cashbook.sheet.waitFor({ state: 'visible' });

      // 카테고리 fetch 완료 대기
      await cashbook.categoryChip('식비').waitFor({ state: 'attached', timeout: 10000 });

      // 부모 chip 클릭 → 자식 chip 펼쳐짐
      await cashbook.categoryChip('식비').click();
      await expect(cashbook.categoryChip('외식')).toBeVisible();

      // 자식 chip 선택
      await cashbook.categoryChip('외식').click();

      // 브레드크럼에 "식비 ... > 외식"
      await expect(cashbook.categoryBreadcrumb).toContainText('식비');
      await expect(cashbook.categoryBreadcrumb).toContainText('외식');
    });

    test('선택된 카테고리의 description과 examples가 hint로 노출된다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '식비',
        icon: 'bowl_food',
        description: '부부가 함께한 장보기·외식·배달',
        examples: ['마트', '코스트코', '배달'],
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.addButton.click();
      await cashbook.sheet.waitFor({ state: 'visible' });

      await cashbook.categoryChip('식비').waitFor({ state: 'attached', timeout: 10000 });
      await cashbook.categoryChip('식비').click();

      await expect(cashbook.categoryHint).toContainText('장보기·외식·배달');
      await expect(cashbook.categoryHint).toContainText('마트');
    });

    test('메모와 매칭되는 카테고리가 추천 chip으로 노출되고 탭하면 선택된다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '식비',
        icon: 'bowl_food',
        examples: ['마트', '코스트코', '배달'],
      });
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_personal',
        name: '교통',
        icon: 'bus',
        examples: ['지하철', '버스'],
      });

      const cashbook = new CashbookPage(page);
      await cashbook.goto();
      await cashbook.addButton.click();
      await cashbook.sheet.waitFor({ state: 'visible' });

      // 카테고리 fetch 완료 대기 (추천 계산은 categories에 의존)
      await cashbook.categoryChip('식비').waitFor({ state: 'attached', timeout: 10000 });

      await cashbook.amountInput.fill('30000');
      await cashbook.memoInput.fill('코스트코');

      await expect(cashbook.categoryRecommendations).toBeVisible();
      await expect(cashbook.recommendedChip('식비')).toBeVisible();

      await cashbook.recommendedChip('식비').click();
      await expect(cashbook.categoryBreadcrumb).toContainText('식비');
    });
  });
});
