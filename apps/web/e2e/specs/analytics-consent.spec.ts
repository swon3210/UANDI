import { expect, type Page } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { expectUsedFeatures, recordedEvents } from '../helpers/analytics';
import { getUserAnalyticsConsent, patchUserAnnouncementFields } from '../helpers/emulator';
import { CashbookPage } from '../page-objects/CashbookPage';
import { SettingsPage } from '../page-objects/SettingsPage';

// 이용 기록 보내기 — docs/09-analytics.md 「동의」

const SHEET = 'analytics-consent-sheet';
const OPEN_TIMEOUT = 15000;
/** "열리지 않음"을 확인할 때 자동 열림 지연(1.5초)을 충분히 넘겨 기다린다 */
const NOT_OPEN_WAIT_MS = 3000;

async function openDashboard(page: Page) {
  await page.goto('/inner/cashbook');
  await expect(page.getByTestId('dashboard-header')).toBeVisible({ timeout: 15000 });
}

async function expectSheetNotOpened(page: Page) {
  await openDashboard(page);
  await page.waitForTimeout(NOT_OPEN_WAIT_MS);
  await expect(page.getByTestId(SHEET)).toHaveCount(0);
}

/** 달력 보기로 바꾼다 — 동의했다면 calendar_view 가 남는 행동 */
async function switchToCalendar(page: Page) {
  const cashbook = new CashbookPage(page);
  await cashbook.goto();
  await cashbook.viewCalendarTab.click();
  await expect(cashbook.calendar).toBeVisible();
}

test.describe('이용 기록 보내기', () => {
  test.describe('아직 답하지 않은 사용자', () => {
    test.use({ seedAnalyticsConsent: null });

    test('대시보드에서 한 번 묻고, 「동의할게요」를 누른 뒤부터 보낸다', async ({
      authedContext,
    }) => {
      const { page, uid } = authedContext;
      const sheet = page.getByTestId(SHEET);
      await expect(sheet).toBeVisible({ timeout: OPEN_TIMEOUT });
      expect(await getUserAnalyticsConsent(uid)).toBeNull();

      await sheet.getByTestId('analytics-consent-accept').click();
      await expect(sheet).toBeHidden();
      await expect.poll(() => getUserAnalyticsConsent(uid)).toBe(true);

      await expectSheetNotOpened(page);
      await switchToCalendar(page);
      await expectUsedFeatures(page, ['calendar_view:screen']);
    });

    test('「동의하지 않을게요」를 누르면 아무것도 보내지 않고 다시 묻지 않는다', async ({
      authedContext,
    }) => {
      const { page, uid } = authedContext;
      const sheet = page.getByTestId(SHEET);
      await expect(sheet).toBeVisible({ timeout: OPEN_TIMEOUT });
      await sheet.getByTestId('analytics-consent-decline').click();
      await expect(sheet).toBeHidden();
      await expect.poll(() => getUserAnalyticsConsent(uid)).toBe(false);

      await expectSheetNotOpened(page);
      await switchToCalendar(page);
      expect(await recordedEvents(page)).toEqual([]);
    });

    test('답하지 않고 닫으면 보내지 않는 것으로 남긴다', async ({ authedContext }) => {
      const { page, uid } = authedContext;
      const sheet = page.getByTestId(SHEET);
      await expect(sheet).toBeVisible({ timeout: OPEN_TIMEOUT });
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expect.poll(() => getUserAnalyticsConsent(uid)).toBe(false);
    });

    test('방침을 보러 가면 답으로 치지 않는다', async ({ authedContext }) => {
      const { page, uid } = authedContext;
      const sheet = page.getByTestId(SHEET);
      await expect(sheet).toBeVisible({ timeout: OPEN_TIMEOUT });
      await sheet.getByTestId('analytics-consent-policy').click();
      await page.waitForURL('**/privacy');
      expect(await getUserAnalyticsConsent(uid)).toBeNull();
    });

    test('안 읽은 공지가 있으면 공지만 띄우고 다음 방문에 묻는다', async ({ authedContext }) => {
      const { page, uid } = authedContext;
      await patchUserAnnouncementFields(uid, { createdAt: new Date('2020-01-01T00:00:00+09:00') });
      await openDashboard(page);
      const announcement = page.getByTestId('announcement-sheet');
      await expect(announcement).toBeVisible({ timeout: OPEN_TIMEOUT });
      await page.getByTestId('announcement-confirm').click();
      await expect(announcement).toBeHidden();
      await page.waitForTimeout(NOT_OPEN_WAIT_MS);
      await expect(page.getByTestId(SHEET)).toHaveCount(0);

      await openDashboard(page);
      await expect(page.getByTestId(SHEET)).toBeVisible({ timeout: OPEN_TIMEOUT });
    });

    test.describe('온보딩 투어를 아직 안 봤으면', () => {
      test.use({ seedTourSeen: false });

      test('이번 방문에는 묻지 않는다', async ({ authedContext }) => {
        const { page } = authedContext;
        await expect(page.getByTestId('service-tour-overlay')).toBeVisible({
          timeout: OPEN_TIMEOUT,
        });
        await page.waitForTimeout(NOT_OPEN_WAIT_MS);
        await expect(page.getByTestId(SHEET)).toHaveCount(0);
      });
    });
  });

  test.describe('설정의 스위치', () => {
    test('켜면 보내기 시작하고, 끄면 멈추면서 분석용 쿠키를 지운다', async ({ authedContext }) => {
      const { page, uid } = authedContext;
      const settings = new SettingsPage(page);
      await settings.goto();
      await expect(settings.analyticsSwitch).not.toBeChecked();

      await settings.analyticsSwitch.click();
      await expect(settings.analyticsSwitch).toBeChecked();
      await expect.poll(() => getUserAnalyticsConsent(uid)).toBe(true);
      await switchToCalendar(page);
      await expectUsedFeatures(page, ['calendar_view:screen']);

      await settings.goto();
      await expect(settings.analyticsSwitch).toBeChecked();
      await page.evaluate(() => {
        document.cookie = '_ga=GA1.1.1.1; path=/';
        document.cookie = '_ga_TEST=GS1.1.1; path=/';
      });
      await settings.analyticsSwitch.click();
      await expect(settings.analyticsSwitch).not.toBeChecked();
      await expect.poll(() => getUserAnalyticsConsent(uid)).toBe(false);
      await expect.poll(() => page.evaluate(() => document.cookie)).not.toContain('_ga');

      await switchToCalendar(page);
      expect(await recordedEvents(page)).toEqual([]);
    });
  });
});
