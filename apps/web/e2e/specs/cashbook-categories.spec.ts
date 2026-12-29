import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import {
  getAiCategoryRules,
  seedAiCategoryRules,
  seedDefaultCategories,
  seedCashbookEntry,
  seedCashbookCategory,
} from '../helpers/emulator';
import { CashbookCategoriesPage } from '../page-objects/CashbookCategoriesPage';

test.describe('카테고리 설정', () => {
  test.describe('카테고리 목록', () => {
    test('탭별로 카테고리가 표시된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();

      // 기본 탭은 수입
      await expect(categoriesPage.tab('수입')).toHaveAttribute('data-state', 'active');
      await expect(categoriesPage.categoryItem('정기급여')).toBeVisible();
      await expect(categoriesPage.categoryItem('상여')).toBeVisible();

      // 지출 탭
      await categoriesPage.selectTab('지출');
      await expect(categoriesPage.categoryItem('월세')).toBeVisible();
      await expect(categoriesPage.categoryItem('식비')).toBeVisible();
      await expect(categoriesPage.categoryItem('여행')).toBeVisible();
    });

    test('서브그룹별로 카테고리가 그룹핑된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();

      // 수입 탭: 정기/비정기 섹션 헤더
      await expect(categoriesPage.sectionHeader('regular_income')).toBeVisible();
      await expect(categoriesPage.sectionHeader('irregular_income')).toBeVisible();

      // 지출 탭: 고정/변동 공통/변동 각자 섹션 헤더
      await categoriesPage.selectTab('지출');
      await expect(categoriesPage.sectionHeader('fixed_expense')).toBeVisible();
      await expect(categoriesPage.sectionHeader('variable_common')).toBeVisible();
      await expect(categoriesPage.sectionHeader('variable_personal')).toBeVisible();
    });
  });

  test.describe('카테고리 추가', () => {
    test('새 카테고리를 추가하면 목록에 표시된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();

      await categoriesPage.addCategory('보너스', { icon: 'gift' });

      await expect(categoriesPage.categoryItem('보너스')).toBeVisible();
    });

    test('같은 수입/지출 안에 이미 있는 이름으로는 추가할 수 없다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();

      // 수입 탭에서 이미 있는 '상여'를 다시 추가 시도 (구분이 달라도 이름은 하나여야 한다).
      // 폼은 열 때의 목록으로 이름을 검사하므로 목록이 뜬 뒤에 연다.
      await expect(categoriesPage.categoryItem('상여')).toBeVisible();
      await categoriesPage.addButton.click();
      await categoriesPage.nameInput.fill('상여');
      await categoriesPage.saveButton.click();

      await expect(page.getByText('이미 같은 이름의 카테고리가 있어요')).toBeVisible();
      await expect(categoriesPage.categoryItem('상여')).toHaveCount(1);
    });
  });

  test.describe('카테고리 추가 기본값', () => {
    test('이름만 적고 저장하면 변동 지출 (공통)에 들어간다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');
      await expect(categoriesPage.categoryItem('식비')).toBeVisible();

      await categoriesPage.addButton.click();
      await expect(categoriesPage.subGroupOption('변동 지출 (공통)')).toBeChecked();
      await expect(categoriesPage.nameInput).toHaveAttribute('placeholder', '예: 반려동물');
      await categoriesPage.nameInput.fill('반려동물');
      await categoriesPage.saveButton.click();
      await expect(categoriesPage.sheet).toHaveCount(0);

      await categoriesPage.openEdit('반려동물');
      await expect(categoriesPage.subGroupOption('변동 지출 (공통)')).toBeChecked();
    });
  });

  test.describe('탭과 목록 줄', () => {
    test('지출 탭이 먼저 열리고, 미분류 화면에 다녀와도 보던 탭이 유지된다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      await page.goto('/inner/cashbook/categories');
      const categoriesPage = new CashbookCategoriesPage(page);
      await expect(categoriesPage.tab('지출')).toHaveAttribute('data-state', 'active');
      await expect(categoriesPage.categoryItem('월세')).toBeVisible();

      await categoriesPage.selectTab('수입');
      await expect(categoriesPage.categoryItem('상여')).toBeVisible();
      await page.getByTestId('categories-orphans-link').click();
      await expect(page.getByTestId('orphans-header')).toBeVisible();
      await page.goBack();

      await expect(categoriesPage.tab('수입')).toHaveAttribute('data-state', 'active');
      await expect(categoriesPage.categoryItem('상여')).toBeVisible();
    });

    test('줄에는 이름만 있고, 하위 추가와 삭제는 편집 화면에 있다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');
      await expect(categoriesPage.categoryItem('식비')).toHaveText('식비');
      await expect(categoriesPage.categoryItem('식비').getByRole('button')).toHaveCount(1);

      await categoriesPage.openEdit('식비');
      await expect(categoriesPage.addChildAction).toBeVisible();
      await expect(categoriesPage.deleteAction).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(categoriesPage.sheet).toHaveCount(0);

      // 하위 카테고리는 2단계까지라 하위 추가가 없다
      await categoriesPage.addChildCategory('식비', '외식');
      await expect(categoriesPage.childChip('외식')).toBeVisible();
      await expect(categoriesPage.sheet).toHaveCount(0);
      await categoriesPage.openEditChild('외식');
      await expect(categoriesPage.deleteAction).toBeVisible();
      await expect(categoriesPage.addChildAction).toHaveCount(0);
    });
  });

  test.describe('카테고리 편집', () => {
    test('카테고리를 편집하면 변경 사항이 반영된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();

      await categoriesPage.editCategory('상여', '성과급');

      await expect(categoriesPage.categoryItem('성과급')).toBeVisible();
      await expect(categoriesPage.categoryItem('상여')).not.toBeVisible();
    });

    test('카테고리 이름을 바꾸면 그 이름을 가리키던 AI 분류 규칙도 따라 바뀐다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await seedAiCategoryRules(coupleId, [{ match: '보너스', category: '상여' }]);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.editCategory('상여', '성과급');
      await expect(categoriesPage.categoryItem('성과급')).toBeVisible();

      await expect
        .poll(async () => getAiCategoryRules(coupleId))
        .toEqual([{ match: '보너스', category: '성과급' }]);
    });
  });

  test.describe('저장하면 달라지는 것 안내', () => {
    test('이름을 바꾸면 지난 내역이 옛 이름에 남는다고 알려 주고, 되돌리면 사라진다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.openEdit('상여');
      await expect(categoriesPage.renameNotice).toHaveCount(0);

      await categoriesPage.nameInput.fill('성과급');
      await expect(categoriesPage.renameNotice).toContainText('‘상여’에 남아 미분류가 돼요');
      await expect(categoriesPage.renameNotice).not.toContainText('지출로 잡혀요');

      await categoriesPage.nameInput.fill('상여');
      await expect(categoriesPage.renameNotice).toHaveCount(0);
    });

    test('구분을 바꾸면 하위 카테고리와 정기 발생이 어떻게 되는지 알려 준다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      const parentId = await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'fixed_expense',
        name: '모으기',
        icon: 'piggy_bank',
        recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 25 },
      });
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'fixed_expense',
        name: '청약',
        icon: 'house',
        parentCategoryId: parentId,
      });

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');
      await categoriesPage.openEdit('모으기');
      await expect(categoriesPage.moveNotice).toHaveCount(0);

      await categoriesPage.pickSubGroup('저축·투자');
      await expect(categoriesPage.moveNotice).toContainText('지난 내역도 지출 합계에서 빠져요');
      await expect(categoriesPage.moveNotice).toContainText('하위 카테고리 청약도 함께 바뀌어요');
      await expect(categoriesPage.moveNotice).not.toContainText('꺼져요');

      await categoriesPage.pickSubGroup('변동 지출 (공통)');
      await expect(categoriesPage.moveNotice).not.toContainText('지출 합계');
      await expect(categoriesPage.moveNotice).toContainText(
        '정해 둔 발생일과 알림, 자동 기록은 꺼져요'
      );

      await categoriesPage.pickSubGroup('고정 지출');
      await expect(categoriesPage.moveNotice).toHaveCount(0);
    });

    test('저축·투자 카테고리의 이름을 바꾸면 지난 내역이 지출로 잡힌다고 알려 준다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'saving',
        name: '적금',
        icon: 'piggy_bank',
      });

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');
      await categoriesPage.openEdit('적금');
      await categoriesPage.nameInput.fill('청년 적금');
      await expect(categoriesPage.renameNotice).toContainText('지출로 잡혀요');

      // 구분까지 바꿔도 지난 내역은 옛 이름에 남으므로 합계 안내는 겹쳐 적지 않는다
      await categoriesPage.pickSubGroup('고정 지출');
      await expect(categoriesPage.moveNotice).toHaveCount(0);
    });
  });

  test.describe('편집 화면 아래쪽', () => {
    test('설정을 펼쳐 길어져도 저장 버튼은 화면에 남는다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      await page.setViewportSize({ width: 390, height: 664 });

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');
      await categoriesPage.openEdit('월세');
      await page.getByTestId('category-look-trigger').click();

      await expect(categoriesPage.sheet.getByText('색상')).toBeAttached();
      await expect(categoriesPage.saveButton).toBeInViewport({ ratio: 1 });
      await expect(categoriesPage.deleteAction).not.toBeInViewport();
    });

    test('고치던 내용이 있으면 하위를 추가하고 돌아와도 그대로 남아 있다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');
      await categoriesPage.openEdit('식비');
      await categoriesPage.nameInput.fill('먹는 것');
      await categoriesPage.addChildAction.click();

      const childSheet = page
        .getByTestId('category-form-sheet')
        .filter({ has: page.getByTestId('locked-parent') });
      await childSheet.getByLabel('이름').fill('외식');
      await childSheet.getByRole('button', { name: '저장' }).click();
      await expect(childSheet).toHaveCount(0);

      await expect(categoriesPage.nameInput).toHaveValue('먹는 것');
      await categoriesPage.saveButton.click();
      await expect(
        categoriesPage.categoryItem('먹는 것').getByTestId('category-child-외식')
      ).toBeVisible();
    });
  });

  test.describe('카테고리 삭제', () => {
    test('카테고리를 삭제하면 목록에서 사라진다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();

      // 인센티브 삭제
      await categoriesPage.selectTab('수입');
      await categoriesPage.deleteCategory('인센티브');

      // 쓰는 곳이 없어도 한 번 묻는다
      await expect(page.getByText('‘인센티브’ 카테고리를 삭제할까요?')).toBeVisible();
      await page.getByTestId('confirm-accept').click();

      await expect(categoriesPage.categoryItem('인센티브')).not.toBeVisible();
      await expect(categoriesPage.sheet).toHaveCount(0);
    });

    test('삭제 확인에서 취소하면 카테고리가 남는다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();

      await categoriesPage.selectTab('수입');
      await categoriesPage.deleteCategory('인센티브');
      await page.getByTestId('confirm-cancel').click();

      // 편집하던 화면으로 돌아온다
      await expect(page.getByTestId('confirm-dialog')).not.toBeVisible();
      await expect(categoriesPage.nameInput).toHaveValue('인센티브');
      await page.keyboard.press('Escape');
      await expect(categoriesPage.sheet).toHaveCount(0);
      await expect(categoriesPage.categoryItem('인센티브')).toBeVisible();
    });

    test('사용 중인 카테고리 삭제 시 확인 다이얼로그가 표시된다', async ({ authedContext }) => {
      const { page, uid, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);
      // 정기급여 카테고리를 사용하는 항목 생성
      await seedCashbookEntry(coupleId, uid, {
        type: 'income',
        amount: 3000000,
        category: '정기급여',
      });

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();

      await categoriesPage.deleteCategory('정기급여');

      // 확인 다이얼로그가 표시됨
      await expect(page.getByText('사용 중인 항목이')).toBeVisible();

      // 확인 클릭 시 삭제됨
      await page.getByTestId('confirm-accept').click();
      await expect(categoriesPage.categoryItem('정기급여')).not.toBeVisible();
    });
  });

  test.describe('카테고리 계층 (부모-자식)', () => {
    test('부모 카테고리에 자식을 추가하면 부모 카드 아래에 자식 chip이 표시된다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.addChildCategory('식비', '외식', {
        examples: ['외식', '배달'],
      });

      // 자식 chip이 보임
      await expect(categoriesPage.childChip('외식')).toBeVisible();
      // 부모 카드 안에 있음 (자식 chip은 부모 카드 내부 testid 영역)
      await expect(
        categoriesPage.categoryItem('식비').getByTestId('category-child-외식')
      ).toBeVisible();
    });

    test('자식 카테고리 chip에는 subGroup 뱃지를 중복 표시하지 않는다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      const parentId = await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '식비',
        icon: 'bowl_food',
      });
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '외식',
        icon: 'fork_knife',
        parentCategoryId: parentId,
      });

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      // 자식은 부모의 subGroup을 따르므로 chip에 "공통" 뱃지를 따로 표시하지 않는다
      await expect(categoriesPage.childChip('외식')).toBeVisible();
      await expect(categoriesPage.childChip('외식').getByText('공통')).toHaveCount(0);
    });

    test('설명을 저장하면 접힌 줄에 보이고 다시 편집할 때 복원된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.openEdit('식비');
      await categoriesPage.detailsRow.click();
      await categoriesPage.descriptionInput.fill('둘이 먹는 것');
      await categoriesPage.saveButton.click();
      await expect(categoriesPage.sheet).toHaveCount(0);

      await categoriesPage.openEdit('식비');
      await expect(categoriesPage.detailsRow).toContainText('둘이 먹는 것');
      await categoriesPage.detailsRow.click();
      await expect(categoriesPage.descriptionInput).toHaveValue('둘이 먹는 것');
    });

    test('examples를 입력 후 다시 편집 시 그대로 복원된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.openEdit('식비');
      await categoriesPage.detailsRow.click();
      for (const ex of ['장보기', '외식', '배달']) {
        await categoriesPage.examplesInput.fill(ex);
        await categoriesPage.examplesInput.press('Enter');
      }
      await categoriesPage.saveButton.click();
      await expect(categoriesPage.sheet).toHaveCount(0);

      // 재오픈
      await categoriesPage.openEdit('식비');
      await categoriesPage.detailsRow.click();
      for (const ex of ['장보기', '외식', '배달']) {
        await expect(categoriesPage.sheet.getByText(ex, { exact: true })).toBeVisible();
      }
    });

    test('자식 카테고리를 편집하면 chip 라벨이 변경된다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      const parentId = await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '식비',
        icon: 'bowl_food',
      });
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '외식',
        icon: 'fork_knife',
        parentCategoryId: parentId,
      });

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.editChildCategory('외식', '점심 외식');

      await expect(categoriesPage.childChip('점심 외식')).toBeVisible();
      await expect(categoriesPage.childChip('외식')).not.toBeVisible();
    });

    test('자식 카테고리를 단독 삭제하면 자식 chip만 사라진다', async ({ authedContext }) => {
      const { page, coupleId } = authedContext;
      const parentId = await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '식비',
        icon: 'bowl_food',
      });
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '외식',
        icon: 'fork_knife',
        parentCategoryId: parentId,
      });

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.deleteChildCategory('외식');
      await page.getByTestId('confirm-accept').click();

      await expect(categoriesPage.childChip('외식')).not.toBeVisible();
      // 부모는 유지됨
      await expect(categoriesPage.categoryItem('식비')).toBeVisible();
    });

    test('자식이 있는 부모를 삭제하면 자식 개수 경고가 표시되고 확인 시 자식까지 함께 삭제된다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      const parentId = await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '식비',
        icon: 'bowl_food',
      });
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '외식',
        icon: 'fork_knife',
        parentCategoryId: parentId,
      });
      await seedCashbookCategory(coupleId, {
        group: 'expense',
        subGroup: 'variable_common',
        name: '장보기',
        icon: 'shopping_bag',
        parentCategoryId: parentId,
      });

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.deleteCategory('식비');

      await expect(page.getByText('하위 카테고리 2개')).toBeVisible();
      await page.getByTestId('confirm-accept').click();

      await expect(categoriesPage.categoryItem('식비')).not.toBeVisible();
      await expect(categoriesPage.childChip('외식')).not.toBeVisible();
      await expect(categoriesPage.childChip('장보기')).not.toBeVisible();
    });

    test('자식 추가 시트에는 부모 정보가 잠긴 상태로 subGroup 뱃지와 함께 표시된다', async ({
      authedContext,
    }) => {
      const { page, coupleId } = authedContext;
      await seedDefaultCategories(coupleId);

      const categoriesPage = new CashbookCategoriesPage(page);
      await categoriesPage.goto();
      await categoriesPage.selectTab('지출');

      await categoriesPage.openAddChild('식비');

      await expect(categoriesPage.lockedParentLabel).toContainText('식비');
      await expect(categoriesPage.lockedParentLabel).toContainText('공통');
    });
  });
});
