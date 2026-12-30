import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { seedDefaultCategories } from '../helpers/emulator';
import { CashbookCategoriesPage } from '../page-objects/CashbookCategoriesPage';
import { NotificationSettingsPage } from '../page-objects/NotificationSettingsPage';

test.describe('고정 지출·수입 정기 알림', () => {
  test.describe('카테고리 정기 발생 설정', () => {
    test('고정 지출(월세) 편집 시트에는 정기 발생 섹션이 노출된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.openEdit('월세');

      // 접힌 한 줄로 보이고, 누르면 펼쳐진다
      await expect(categoriesPage.recurrenceRow).toContainText('없음');
      await expect(categoriesPage.recurrenceSection).toHaveCount(0);
      await categoriesPage.recurrenceRow.click();
      await expect(categoriesPage.recurrenceSwitch).toBeVisible();
    });

    test('변동 지출(식비)에는 정기 발생 섹션이 노출되지 않는다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.openEdit('식비');

      await expect(categoriesPage.sheet).toBeVisible();
      await expect(categoriesPage.recurrenceRow).toHaveCount(0);
    });

    test('매월 며칠 + 예상 금액을 저장하면 재편집 시 복원된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      // 월세에 매월 25일 · 예상 800,000원 설정
      await categoriesPage.openEdit('월세');
      await categoriesPage.recurrenceRow.click();
      await categoriesPage.recurrenceSwitch.click();
      await categoriesPage.recurrenceDayInput.fill('25');
      await categoriesPage.recurrenceAmountInput.fill('800000');
      await categoriesPage.saveButton.click();

      // 재오픈 시 값 복원 — 접힌 줄에 요약이 보인다
      await expect(categoriesPage.sheet).toHaveCount(0);
      await categoriesPage.openEdit('월세');
      await expect(categoriesPage.recurrenceRow).toContainText('매월 25일 · 800,000원');
      await categoriesPage.recurrenceRow.click();
      await expect(categoriesPage.recurrenceSwitch).toBeChecked();
      await expect(categoriesPage.recurrenceDayInput).toHaveValue('25');
      await expect(categoriesPage.recurrenceAmountInput).toHaveValue('800,000');
    });

    test('매월 몇째 주 요일을 저장하면 재편집 시 복원된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      // 보험에 둘째 주 수요일 설정
      await categoriesPage.openEdit('보험');
      await categoriesPage.recurrenceRow.click();
      await categoriesPage.recurrenceSwitch.click();
      await categoriesPage.recurrenceMoreRow.click();
      await categoriesPage.recurrenceKind('nthWeekday').click();
      await expect(categoriesPage.recurrenceDayInput).toHaveCount(0);
      await categoriesPage.recurrenceWeekButton(2).click();
      await categoriesPage.recurrenceWeekdayButton(3).click(); // 수요일
      await categoriesPage.saveButton.click();

      // 재오픈 시 선택 복원
      await expect(categoriesPage.sheet).toHaveCount(0);
      await categoriesPage.openEdit('보험');
      await categoriesPage.recurrenceRow.click();
      await expect(categoriesPage.recurrenceSwitch).toBeChecked();
      await expect(categoriesPage.recurrenceWeekButton(2)).toHaveAttribute('data-selected', 'true');
      await expect(categoriesPage.recurrenceWeekdayButton(3)).toHaveAttribute(
        'data-selected',
        'true'
      );
    });

    test('주기와 미리 알림은 접혀 있고, 접힌 채로 지금 값을 보여 준다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');
      await categoriesPage.openEdit('월세');
      await categoriesPage.recurrenceRow.click();
      await categoriesPage.recurrenceSwitch.click();
      await categoriesPage.recurrenceDayInput.fill('25');

      await expect(categoriesPage.recurrenceMoreRow).toContainText('매월 · 당일 알림');
      await expect(categoriesPage.recurrenceLeadInput).toHaveCount(0);

      await categoriesPage.recurrenceMoreRow.click();
      await page.getByTestId('recurrence-interval-2').click();
      await categoriesPage.recurrenceLeadInput.fill('3');
      await categoriesPage.recurrenceMoreRow.click();
      await expect(categoriesPage.recurrenceMoreRow).toContainText('격월 · 3일 전 알림');
      await categoriesPage.saveButton.click();
      await expect(categoriesPage.recurrenceBadge('월세')).toContainText('격월 25일');
    });

    test('발생일을 빠뜨리고 저장하면 무엇이 빠졌는지 알려 준다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');
      await categoriesPage.openEdit('월세');
      await categoriesPage.recurrenceRow.click();
      await categoriesPage.recurrenceSwitch.click();
      await categoriesPage.recurrenceRow.click(); // 접어 둔 채로 저장
      await categoriesPage.saveButton.click();

      await expect(categoriesPage.recurrenceDayInput).toBeVisible();
      await expect(categoriesPage.sheet).toContainText('며칠에 발생하는지 입력해주세요');
    });

    test('고정 수입(정기급여)도 정기 발생을 설정할 수 있다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      // 수입 탭이 기본

      await categoriesPage.openEdit('정기급여');
      await expect(categoriesPage.recurrenceRow).toBeVisible();
      await categoriesPage.recurrenceRow.click();
      await categoriesPage.recurrenceSwitch.click();
      await categoriesPage.recurrenceDayInput.fill('10');
      await categoriesPage.saveButton.click();

      await expect(categoriesPage.sheet).toHaveCount(0);
      await categoriesPage.openEdit('정기급여');
      await categoriesPage.recurrenceRow.click();
      await expect(categoriesPage.recurrenceDayInput).toHaveValue('10');
    });

    test('정기 발생을 저장하면 카테고리 카드에 배지가 표시된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.openEdit('월세');
      await categoriesPage.recurrenceRow.click();
      await categoriesPage.recurrenceSwitch.click();
      await categoriesPage.recurrenceDayInput.fill('25');
      await categoriesPage.saveButton.click();

      await expect(categoriesPage.recurrenceBadge('월세')).toContainText('매월 25일');
    });

    test('정기 발생이 있는 고정 지출을 변동 지출로 바꾸면 정기 발생이 함께 해제된다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.openEdit('월세');
      await categoriesPage.recurrenceRow.click();
      await categoriesPage.recurrenceSwitch.click();
      await categoriesPage.recurrenceDayInput.fill('25');
      await categoriesPage.saveButton.click();
      await expect(categoriesPage.recurrenceBadge('월세')).toContainText('매월 25일');

      // 구분을 변동 지출로 변경 → 정기 발생 섹션이 사라지고, 저장하면 recurrence도 제거된다.
      await categoriesPage.openEdit('월세');
      await categoriesPage.sheet.getByText('변동 지출 (공통)', { exact: true }).click();
      await expect(categoriesPage.recurrenceRow).toHaveCount(0);
      await categoriesPage.saveButton.click();
      await expect(categoriesPage.sheet).toBeHidden();

      await expect(categoriesPage.categoryItem('월세')).toBeVisible();
      await expect(categoriesPage.recurrenceBadge('월세')).toHaveCount(0);
    });

    test('고정 지출의 자식 카테고리도 정기 발생을 설정하면 chip에 배지가 표시된다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      // 고정 지출(월세)에 자식 추가 → 자식은 부모의 고정 구분을 상속
      await categoriesPage.addChildCategory('월세', '주차비');

      // 자식 편집 시트에 정기 발생 섹션이 노출된다(부모 구분 상속)
      await categoriesPage.openEditChild('주차비');
      await categoriesPage.recurrenceRow.click();
      await categoriesPage.recurrenceSwitch.click();
      await categoriesPage.recurrenceDayInput.fill('5');
      await categoriesPage.saveButton.click();

      // 자식 chip에 "매월 5일" 배지 표시
      await expect(categoriesPage.childRecurrenceBadge('주차비')).toContainText('매월 5일');
    });
  });

  test.describe('알림 설정', () => {
    test('고정 지출·수입 알림 토글이 표시되고 저장 후 유지된다', async ({ authedContext }) => {
      const { page } = authedContext;

      const notifPage = new NotificationSettingsPage(page);
      await notifPage.goto();

      // 토글 노출
      await expect(notifPage.recurringTransactionSwitch).toBeVisible();

      // 기본 on → off로 변경 후 저장
      await notifPage.recurringTransactionSwitch.click();
      await page.getByRole('button', { name: '저장' }).click();
      await expect(page.getByText('알림 설정이 저장되었습니다')).toBeVisible({ timeout: 5000 });

      // 새로고침 후에도 off 유지
      await notifPage.goto();
      await expect(notifPage.recurringTransactionSwitch).not.toBeChecked();
    });
  });
});
