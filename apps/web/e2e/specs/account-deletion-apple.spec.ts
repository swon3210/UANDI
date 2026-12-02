import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { AccountPage } from '../page-objects/AccountPage';
import { fakeAppleIdToken, lookupAuthUserByEmail, userDocumentExists } from '../helpers/emulator';

// Apple 계정 탈퇴 — docs/04-auth-flow.md 「Apple 계정 연결 끊기」.
// Apple 은 계정 삭제 시 이용자의 Apple 토큰 폐기를 요구한다(App Store 심사 지침 5.1.1(v)).
// 폐기에 쓸 토큰은 방금 한 Apple 로그인에서만 얻을 수 있어, 확인 다이얼로그 뒤에 Apple 재인증을 거친다.
//
// 무엇을 실제로 돌리고 무엇을 대신하나:
// - Apple 로그인 "화면"(팝업·리다이렉트)만 대신한다. 이 화면은 Google 이 호스팅하는 스크립트가 있어야 떠서
//   네트워크가 막힌 환경에서는 열리지 않는다. 대신 에뮬레이터에 같은 Apple 계정으로 재인증해
//   실제 SDK 가 만든 재인증 결과(UserCredential)를 돌려준다.
// - 재인증 결과 판정, 탈퇴 대기 표식, 토큰 폐기 요청, 서버 탈퇴는 실제 코드가 돈다.
// - Auth 에뮬레이터는 폐기 요청(accounts:revokeToken)을 구현하지 않았다. 이 요청만 가로채 응답하고 내용을 확인한다.

const APPLE_EMAIL = 'user1@test.com';
/** auth.fixture 의 appleAuthedContext 가 만든 Apple 계정의 sub */
const APPLE_SUB = 'apple-sub-user1';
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

type AppleReauthMock = {
  /** true 면 실제 앱(인앱 WebView)처럼 보이게 해 리다이렉트 경로를 탄다 */
  webView: boolean;
  /** Apple 로그인 화면에서 로그인을 마쳤는지, 취소하고 돌아왔는지 */
  outcome: 'completed' | 'cancelled';
};

/**
 * Apple 로그인 화면을 대신한다(다음 페이지 로드부터 적용).
 * - 팝업: 화면 없이 바로 재인증 결과를 돌려주거나(completed), 팝업을 닫은 것처럼 실패한다(cancelled)
 * - 리다이렉트: 페이지를 떠났다 돌아오는 것을 새로고침으로 흉내 내고, 돌아온 뒤의 리다이렉트 결과로
 *   재인증 결과(completed) 또는 "결과 없음"(cancelled)을 준다
 */
async function mockAppleSignInScreen(page: Page, { webView, outcome }: AppleReauthMock) {
  await page.addInitScript(
    ({ idToken, webView, outcome }) => {
      const w = window as any;
      const FLAG = 'e2e:appleReauthRedirect';
      if (webView) w.ReactNativeWebView = { postMessage() {} };

      w.__appleReauthPopupMock = async () => {
        if (outcome === 'cancelled') throw new Error('auth/popup-closed-by-user');
        return w.__reauthenticateWithAppleIdToken(idToken);
      };
      w.__appleReauthRedirectMock = () => {
        sessionStorage.setItem(FLAG, outcome);
        window.location.reload();
        return new Promise(() => {}); // 실제 리다이렉트처럼 페이지를 떠날 때까지 끝나지 않는다
      };
      w.__redirectSignInResultMock = async () => {
        const state = sessionStorage.getItem(FLAG);
        sessionStorage.removeItem(FLAG);
        if (state !== 'completed') return null;
        await w.__auth.authStateReady();
        return w.__reauthenticateWithAppleIdToken(idToken);
      };
    },
    { idToken: fakeAppleIdToken(APPLE_EMAIL, APPLE_SUB), webView, outcome }
  );
}

async function confirmDeletion(account: AccountPage) {
  await account.goto();
  await account.deleteAccountButton.click();
  await expect(account.deleteDialog).toBeVisible();
  await account.deleteConfirm.click();
}

function pendingMarker(page: Page) {
  return page.evaluate((key) => sessionStorage.getItem(key), PENDING_KEY);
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

  test('Apple 계정이 아니면 재로그인 안내 없이 바로 탈퇴하고, 폐기 요청도 보내지 않는다', async ({
    authedPage,
  }) => {
    const revokes = await interceptRevoke(authedPage);
    const account = new AccountPage(authedPage);
    await account.goto();
    await account.deleteAccountButton.click();
    await expect(account.deleteDialog).toBeVisible();
    await expect(account.appleReauthNotice).toHaveCount(0);

    await account.deleteConfirm.click();
    await expect(authedPage).toHaveURL('/', { timeout: 15000 });
    await expect.poll(() => lookupAuthUserByEmail(APPLE_EMAIL)).toBeNull();
    expect(revokes).toHaveLength(0);
  });

  test.describe('앱(WebView) — 리다이렉트 재인증', () => {
    test('Apple 재인증에서 돌아오면 토큰을 폐기하고 탈퇴한다', async ({ appleAuthedContext }) => {
      const { page, uid } = appleAuthedContext;
      const revokes = await interceptRevoke(page);
      await mockAppleSignInScreen(page, { webView: true, outcome: 'completed' });

      await confirmDeletion(new AccountPage(page));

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
      expect(await pendingMarker(page)).toBeNull();
    });

    test('Apple 재인증을 끝내지 않고 돌아오면 탈퇴하지 않는다', async ({ appleAuthedContext }) => {
      const { page, uid } = appleAuthedContext;
      const revokes = await interceptRevoke(page);
      await mockAppleSignInScreen(page, { webView: true, outcome: 'cancelled' });
      const account = new AccountPage(page);

      await confirmDeletion(account);

      await expect(page.getByText(ko.deleteAccount.appleReauthIncomplete)).toBeVisible({
        timeout: 15000,
      });
      await expect(account.header).toBeVisible();
      expect(revokes).toHaveLength(0);
      expect(await lookupAuthUserByEmail(APPLE_EMAIL)).not.toBeNull();
      expect(await userDocumentExists(uid)).toBe(true);

      // 표식이 지워져, 다시 들어와도 탈퇴가 이어지지 않는다
      expect(await pendingMarker(page)).toBeNull();
      await account.goto();
      await expect(account.deleteAccountButton).toBeVisible();
      expect(await lookupAuthUserByEmail(APPLE_EMAIL)).not.toBeNull();
    });

    test('표식 없이 재인증 결과만 있으면(확인을 거치지 않음) 탈퇴하지 않는다', async ({
      appleAuthedContext,
    }) => {
      const { page } = appleAuthedContext;
      const revokes = await interceptRevoke(page);
      await mockAppleSignInScreen(page, { webView: true, outcome: 'completed' });
      const account = new AccountPage(page);
      await account.goto();

      // 탈퇴 확인 없이 "재인증에서 돌아온 상태"만 만든다
      await page.evaluate(() => sessionStorage.setItem('e2e:appleReauthRedirect', 'completed'));
      await page.reload();

      await expect(account.deleteAccountButton).toBeVisible();
      await page.waitForTimeout(2000);
      expect(revokes).toHaveLength(0);
      expect(await lookupAuthUserByEmail(APPLE_EMAIL)).not.toBeNull();
    });

    test('토큰 폐기가 실패해도 탈퇴는 끝까지 처리한다', async ({ appleAuthedContext }) => {
      const { page } = appleAuthedContext;
      const revokes = await interceptRevoke(page, 500);
      await mockAppleSignInScreen(page, { webView: true, outcome: 'completed' });

      await confirmDeletion(new AccountPage(page));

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
      await mockAppleSignInScreen(page, { webView: false, outcome: 'completed' });

      await confirmDeletion(new AccountPage(page));

      await expect(page).toHaveURL('/', { timeout: 20000 });
      expect(revokes).toHaveLength(1);
      expect(revokes[0]).toMatchObject({
        providerId: 'apple.com',
        token: EMULATOR_APPLE_ACCESS_TOKEN,
      });
      await expect.poll(() => lookupAuthUserByEmail(APPLE_EMAIL)).toBeNull();
    });

    test('팝업을 닫아 재인증을 끝내지 않으면 탈퇴하지 않는다', async ({ appleAuthedContext }) => {
      const { page } = appleAuthedContext;
      const revokes = await interceptRevoke(page);
      await mockAppleSignInScreen(page, { webView: false, outcome: 'cancelled' });
      const account = new AccountPage(page);

      await confirmDeletion(account);

      await expect(page.getByText(ko.deleteAccount.appleReauthIncomplete)).toBeVisible({
        timeout: 15000,
      });
      await expect(account.header).toBeVisible();
      expect(revokes).toHaveLength(0);
      expect(await lookupAuthUserByEmail(APPLE_EMAIL)).not.toBeNull();
    });
  });
});
