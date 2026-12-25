import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';

/**
 * 당장 관리하지 않는 기능(재테크 /outer, 커뮤니티 /community)과 제거한 갤러리(/inner/photos)는
 * 접근을 막는다. 가계부만 열려 있다. (src/lib/disabled-features.ts)
 */
test.describe('관리하지 않는 기능 접근 차단', () => {
  const blockedPaths = [
    '/outer',
    '/outer/forex',
    '/outer/forex/USD',
    '/outer/investment',
    '/outer/savings',
    '/outer/allocation',
    '/community',
    '/community/admin',
    '/community/some-post-id',
    '/inner/photos',
    '/inner/photos/folder/some-folder-id',
    '/inner/photos/tag/some-tag',
    '/inner/photos/slideshow',
  ];

  for (const path of blockedPaths) {
    test(`${path} 로 직접 들어가면 가계부로 이동한다`, async ({ authedPage }) => {
      await authedPage.goto(path);
      await expect(authedPage).toHaveURL(/\/inner\/cashbook$/);
    });
  }

  test('비로그인 사용자가 막힌 경로로 들어가면 홈으로 간다', async ({ page }) => {
    await page.goto('/community');
    await expect(page).toHaveURL(/\/$/);
  });

  test('가계부는 그대로 열린다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook');
    await expect(authedPage).toHaveURL(/\/inner\/cashbook$/);
  });

  test('막힌 공간으로 가는 메뉴(사이드바 토글)가 헤더에 없다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook');
    await expect(authedPage.getByTestId('dashboard-header')).toBeVisible();
    await expect(authedPage.getByTestId('sidebar-trigger')).toHaveCount(0);
  });
});
