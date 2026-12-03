import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { seedAiUsage, seedDefaultCategories } from '../helpers/emulator';
import { AssistantPage } from '../page-objects/AssistantPage';

const setKeyboardInset = (px: number) =>
  document.documentElement.style.setProperty('--keyboard-inset', `${px}px`);

test.describe('가상 키보드와 하단 고정 요소', () => {
  test('--keyboard-inset가 커지면 하단 시트가 그만큼 위로 올라온다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    // 수동 입력 폼은 말랑이가 답하지 못했을 때의 안내에서 연다
    await seedAiUsage(coupleId, 9999, 'chat');
    const assistant = new AssistantPage(page);
    await assistant.goto();
    await assistant.openManualEntryFromNotice();

    const sheet = page.getByTestId('entry-form-sheet');
    await expect(sheet).toBeVisible();

    // 키보드가 없으면 하단(0px)에 붙어 있다.
    await page.evaluate(setKeyboardInset, 0);
    await expect(sheet).toHaveCSS('bottom', '0px');

    // 키보드가 250px 떴다고 가정하면 시트가 그만큼 위로 올라가 입력칸이 가려지지 않는다.
    await page.evaluate(setKeyboardInset, 250);
    await expect(sheet).toHaveCSS('bottom', '250px');
  });

  test('--keyboard-inset가 커지면 말랑이 대화의 입력창이 그만큼 위로 올라온다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    const assistant = new AssistantPage(page);
    await assistant.goto();

    await page.evaluate(setKeyboardInset, 0);
    const viewportHeight = page.viewportSize()!.height;
    const bottomOf = async () => {
      const box = await page.getByTestId('assistant-composer').boundingBox();
      return box!.y + box!.height;
    };
    await expect.poll(bottomOf).toBeLessThanOrEqual(viewportHeight);
    const before = await bottomOf();

    await page.evaluate(setKeyboardInset, 250);
    await expect.poll(bottomOf).toBeLessThanOrEqual(before - 249);
  });
});
