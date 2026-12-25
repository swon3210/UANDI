import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { SettingsPage } from '../page-objects/SettingsPage';
import { seedUserDocument, seedCouplePresence } from '../helpers/emulator';

// 언어 설정 — /settings 첫 화면의 "언어" 행에서 한국어/English 를 고른다.
// 선택값은 쿠키(uandi-locale)와 users/{uid}.locale 에 저장돼 새로고침·재로그인 후에도 유지된다.
// Playwright 는 locale: 'ko-KR' 로 고정돼 있어(playwright.config.ts) 기본은 항상 한국어다.

test.describe('설정 — 언어', () => {
  test('기본 언어는 한국어이고 언어 행이 보인다', async ({ authedContext }) => {
    const { page } = authedContext;
    const settings = new SettingsPage(page);
    await settings.goto();

    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
    await expect(settings.header).toContainText('설정');
    await expect(settings.languageRow).toBeVisible();
    await expect(settings.languageSelect).toContainText('한국어');
  });

  test('English 로 바꾸면 화면이 영어로 전환되고 새로고침 후에도 유지된다', async ({
    authedContext,
  }) => {
    // 화면 여러 개를 차례로 연다 — dev 서버가 처음 컴파일하면 기본 30초를 넘길 수 있다
    test.slow();
    const { page } = authedContext;
    const settings = new SettingsPage(page);
    await settings.goto();

    await settings.selectLanguage('en');

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(settings.header).toContainText('Settings');
    await expect(settings.languageSelect).toContainText('English');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(settings.header).toContainText('Settings');

    // 대시보드·프로필 메뉴도 영어로 보인다 (Phase 2 1차 추출 범위)
    await page.goto('/inner/cashbook');
    await expect(page.getByTestId('dashboard-header')).toContainText('Dashboard');
    await page.getByTestId('profile-menu-trigger').click();
    await expect(page.getByTestId('menu-announcements')).toContainText('Announcements');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('menu-announcements')).toBeHidden();

    // 가계부 내역·카테고리 설정도 영어다 (Phase 2 2차 추출 범위)
    await page.goto('/inner/cashbook/history');
    await expect(page.getByTestId('cashbook-header')).toContainText('Entries');
    await page.goto('/inner/cashbook/categories');
    await expect(page.getByTestId('categories-header')).toContainText('Categories');
    // 픽스처 커플엔 카테고리가 없어 빈 상태 + 추가 버튼이 영어로 보인다
    await expect(page.getByRole('button', { name: 'Add category' })).toBeVisible();

    // 계정·의견 보내기·공지사항도 영어다 (Phase 2 7차 추출 범위)
    await page.goto('/settings/account');
    await expect(page.getByTestId('account-header')).toContainText('Account');
    await expect(page.getByTestId('account-info-card')).toContainText('Email');
    await page.goto('/settings/feedback');
    await expect(page.getByTestId('feedback-page')).toContainText('Send feedback');
    await expect(page.getByTestId('feedback-type-idea')).toHaveText('Idea');
    await page.goto('/announcements');
    await expect(page.getByTestId('announcements-header')).toContainText('Announcements');
  });

  test('쿠키가 지워져도(새 기기) users.locale 로 영어가 복원된다', async ({ authedContext }) => {
    const { page, context } = { page: authedContext.page, context: authedContext.page.context() };
    const settings = new SettingsPage(page);
    await settings.goto();
    await settings.selectLanguage('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // 언어 쿠키만 지우고(새 기기 시나리오) 다시 들어오면 AuthInit 이 users.locale 로 복원한다.
    const cookies = await context.cookies();
    await context.clearCookies();
    await context.addCookies(cookies.filter((c) => c.name !== 'uandi-locale'));

    await settings.goto();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(settings.header).toContainText('Settings');
  });

  test('영어로 바꾸면 커플 카드·한마디 시트도 영어다', async ({ twoUserAuthedContext }) => {
    const { page, uid1, uid2, coupleId } = twoUserAuthedContext;
    await seedUserDocument(uid1, 'user1@test.com', coupleId, { displayName: '지수' });
    await seedUserDocument(uid2, 'user2@test.com', coupleId, { displayName: '현우' });
    await seedCouplePresence(coupleId, {
      [uid2]: { lastSeenIso: new Date().toISOString(), message: '사랑해' },
    });
    const settings = new SettingsPage(page);
    await settings.goto();
    await settings.selectLanguage('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    await page.goto('/inner/cashbook');
    const card = page.getByTestId('couple-status-card');
    await expect(card).toContainText('Online');
    await expect(card).toContainText('Tap to edit your message');

    await page.getByTestId('couple-message-edit').click();
    const composer = page.getByTestId('couple-message-composer');
    await expect(composer).toContainText('A message for 현우');
    await expect(composer.getByRole('button', { name: 'Thanks for today ❤️' })).toBeVisible();
  });

  test('영어로 바꾼 뒤 뒤로 가거나 다른 화면으로 이동해도 영어다', async ({ authedContext }) => {
    // 언어별로 미리 만든 화면을 쓰므로, 바꾸기 전에 받아 둔 한국어 화면이 되살아나지 않는지 본다
    test.slow();
    const { page } = authedContext;
    const settings = new SettingsPage(page);
    await page.goto('/inner/cashbook');
    await expect(page.getByTestId('dashboard-header')).toContainText('대시보드');
    await page.getByTestId('profile-menu-trigger').click();
    await page.getByTestId('menu-settings').click();
    await expect(settings.header).toContainText('설정');

    await settings.selectLanguage('en');
    await expect(settings.header).toContainText('Settings');

    await settings.header.getByRole('button').first().click();
    await expect(page.getByTestId('dashboard-header')).toContainText('Dashboard');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    await page.getByTestId('cashbook-tab-history').click();
    await expect(page.getByTestId('cashbook-header')).toContainText('Entries');
    await page.goBack();
    await expect(page.getByTestId('dashboard-header')).toContainText('Dashboard');
  });

  test('주소에는 언어 접두어가 없고, 접두어를 붙인 주소는 열리지 않는다', async ({
    authedContext,
  }) => {
    const { page } = authedContext;
    await page.goto('/inner/cashbook');
    await expect(page).toHaveURL(/\/inner\/cashbook$/);
    for (const path of ['/ko/inner/cashbook', '/en/privacy']) {
      const res = await page.goto(path);
      expect(res?.status()).toBe(404);
    }
  });

  test('공개 안내 문서는 쿠키 언어에 맞춰 한국어·영어판을 보여준다', async ({ page }) => {
    const pages = [
      { path: '/privacy', ko: '개인정보처리방침', en: 'Privacy Policy' },
      { path: '/support', ko: '고객 지원', en: 'Support' },
      { path: '/account-deletion', ko: '계정 및 데이터 삭제', en: 'Account and data deletion' },
    ];
    for (const { path, ko } of pages) {
      await page.goto(path);
      await expect(page.locator('header').first()).toContainText(ko);
    }

    await page
      .context()
      .addCookies([{ name: 'uandi-locale', value: 'en', url: new URL(page.url()).origin }]);
    for (const { path, en } of pages) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('header').first()).toContainText(en);
    }
    await expect(page).toHaveTitle('Account and data deletion | Malang Budget');
  });

  test('한국어로 되돌릴 수 있다', async ({ authedContext }) => {
    const { page } = authedContext;
    const settings = new SettingsPage(page);
    await settings.goto();

    await settings.selectLanguage('en');
    await expect(settings.header).toContainText('Settings');

    await settings.selectLanguage('ko');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
    await expect(settings.header).toContainText('설정');
  });
});
