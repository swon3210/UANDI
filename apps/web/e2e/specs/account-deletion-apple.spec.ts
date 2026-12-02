import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { AccountPage } from '../page-objects/AccountPage';
import { lookupAuthUserByEmail, userDocumentExists } from '../helpers/emulator';

// Apple 계정 탈퇴 — docs/04-auth-flow.md 「Apple 계정 연결 끊기」.
// Apple 은 계정 삭제 시 이용자의 Apple 토큰 폐기를 요구한다(App Store 심사 지침 5.1.1(v)).
// 폐기에 쓸 토큰은 방금 한 Apple 로그인에서만 얻을 수 있어, 확인 다이얼로그 뒤에 Apple 재인증을 거친다.
//
// Auth 에뮬레이터는 Apple 계정 로그인·재인증(가짜 계정 선택 화면)은 지원하지만 폐기 요청
// (accounts:revokeToken)은 구현하지 않았다. 그래서 이 요청만 가로채 응답하고 내용을 확인한다.

const APPLE_EMAIL = 'user1@test.com';
/** 에뮬레이터가 Apple 로그인에 돌려주는 가짜 access token */
const EMULATOR_APPLE_ACCESS_TOKEN = 'FirebaseAuthEmulatorFakeAccessToken_apple.com';
const PENDING_KEY = 'uandi:pendingAccountDeletion';

const ko = JSON.parse(
  readFileSync(resolve(__dirname, '../../messages/ko/settings.json'), 'utf-8')
) as { deleteAccount: Record<string, string> };

type RevokeRequest = { providerId?: string; tokenType?: string; token?: string };

/** 폐기 요청을 가로채 status 로 응답하고, 받은 요청 본문을 모은다 */
async function interceptRevoke(page: Page, status = 200): Promise<RevokeRequest[]> {
  const requests: RevokeRequest[] = [];
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
  };
  await page.route('**/accounts:revokeToken**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    requests.push(request.postDataJSON() as RevokeRequest);
    await route.fulfill({
      status,
      headers: cors,
      contentType: 'application/json',
      body:
        status === 200 ? '{}' : JSON.stringify({ error: { code: status, message: 'INTERNAL' } }),
    });
  });
  return requests;
}

/** 실제 앱(인앱 WebView)처럼 보이게 한다 — 팝업 대신 리다이렉트 재인증 경로를 탄다 */
async function pretendInAppWebView(page: Page) {
  await page.addInitScript(() => {
    (window as any).ReactNativeWebView = { postMessage() {} };
  });
}

async function confirmDeletion(account: AccountPage) {
  await account.goto();
  await account.deleteAccountButton.click();
  await expect(account.deleteDialog).toBeVisible();
  await account.deleteConfirm.click();
}

/** 에뮬레이터의 가짜 Apple 로그인 화면에서 기존 계정을 고른다 */
async function chooseAppleAccount(handlerPage: Page) {
  await handlerPage.locator('li.js-reuse-account').first().click();
}

test.describe('Apple 계정 탈퇴 — 연결 끊기', () => {
  test('Apple 계정의 확인 다이얼로그에는 재로그인 안내가 보인다', async ({
    appleAuthedContext,
  }) => {
    const account = new AccountPage(appleAuthedContext.page);
    await account.goto();
    await expect(account.provider).toContainText('Apple');

    await account.deleteAccountButton.click();
    await expect(account.deleteDialog).toBeVisible();
    await expect(account.appleReauthNotice).toHaveText(ko.deleteAccount.appleReauthNotice);
  });

  test('Apple 계정이 아니면 재로그인 안내가 없다', async ({ authedPage }) => {
    const account = new AccountPage(authedPage);
    await account.goto();
    await account.deleteAccountButton.click();
    await expect(account.deleteDialog).toBeVisible();
    await expect(account.appleReauthNotice).toHaveCount(0);
  });

  test.describe('앱(WebView) — 리다이렉트 재인증', () => {
    test('Apple 재인증에서 돌아오면 토큰을 폐기하고 탈퇴한다', async ({ appleAuthedContext }) => {
      const { page, uid } = appleAuthedContext;
      const revokes = await interceptRevoke(page);
      await pretendInAppWebView(page);
      const account = new AccountPage(page);

      await confirmDeletion(account);
      // 페이지를 떠나 Apple 로그인 화면(에뮬레이터)으로 간다
      await page.waitForURL(/\/emulator\/auth\/handler/, { timeout: 15000 });
      await chooseAppleAccount(page);

      await expect(page).toHaveURL('/', { timeout: 20000 });
      expect(revokes).toHaveLength(1);
      expect(revokes[0]).toMatchObject({
        providerId: 'apple.com',
        tokenType: 'ACCESS_TOKEN',
        token: EMULATOR_APPLE_ACCESS_TOKEN,
      });
      await expect.poll(() => lookupAuthUserByEmail(APPLE_EMAIL)).toBeNull();
      expect(await userDocumentExists(uid)).toBe(false);
      // 표식은 한 번만 쓴다
      expect(await page.evaluate((key) => sessionStorage.getItem(key), PENDING_KEY)).toBeNull();
    });

    test('Apple 재인증을 끝내지 않고 돌아오면 탈퇴하지 않는다', async ({ appleAuthedContext }) => {
      const { page, uid } = appleAuthedContext;
      const revokes = await interceptRevoke(page);
      await pretendInAppWebView(page);
      const account = new AccountPage(page);

      await confirmDeletion(account);
      await page.waitForURL(/\/emulator\/auth\/handler/, { timeout: 15000 });
      // 계정을 고르지 않고 앱으로 돌아온다
      await account.goto();

      await expect(page.getByText(ko.deleteAccount.appleReauthIncomplete)).toBeVisible({
        timeout: 15000,
      });
      await expect(account.header).toBeVisible();
      expect(revokes).toHaveLength(0);
      expect(await lookupAuthUserByEmail(APPLE_EMAIL)).not.toBeNull();
      expect(await userDocumentExists(uid)).toBe(true);
      // 표식이 지워져, 다시 들어와도 탈퇴가 이어지지 않는다
      expect(await page.evaluate((key) => sessionStorage.getItem(key), PENDING_KEY)).toBeNull();
      await account.goto();
      await expect(account.deleteAccountButton).toBeVisible();
      expect(await lookupAuthUserByEmail(APPLE_EMAIL)).not.toBeNull();
    });

    test('토큰 폐기가 실패해도 탈퇴는 끝까지 처리한다', async ({ appleAuthedContext }) => {
      const { page } = appleAuthedContext;
      const revokes = await interceptRevoke(page, 500);
      await pretendInAppWebView(page);
      const account = new AccountPage(page);

      await confirmDeletion(account);
      await page.waitForURL(/\/emulator\/auth\/handler/, { timeout: 15000 });
      await chooseAppleAccount(page);

      await expect(page).toHaveURL('/', { timeout: 20000 });
      expect(revokes).toHaveLength(1);
      await expect.poll(() => lookupAuthUserByEmail(APPLE_EMAIL)).toBeNull();
    });
  });

  test.describe('브라우저 — 팝업 재인증', () => {
    test('팝업에서 Apple 재인증을 마치면 토큰을 폐기하고 탈퇴한다', async ({
      appleAuthedContext,
    }) => {
      const { page } = appleAuthedContext;
      const revokes = await interceptRevoke(page);
      const account = new AccountPage(page);

      await account.goto();
      await account.deleteAccountButton.click();
      const popupPromise = page.waitForEvent('popup');
      await account.deleteConfirm.click();
      await chooseAppleAccount(await popupPromise);

      await expect(page).toHaveURL('/', { timeout: 20000 });
      expect(revokes).toHaveLength(1);
      expect(revokes[0]).toMatchObject({
        providerId: 'apple.com',
        token: EMULATOR_APPLE_ACCESS_TOKEN,
      });
      await expect.poll(() => lookupAuthUserByEmail(APPLE_EMAIL)).toBeNull();
    });
  });
});
