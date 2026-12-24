import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { ProfileMenuPage } from '../page-objects/ProfileMenuPage';

/**
 * 전역 헤더 — 좌측 로고(하단 탭 화면)/뒤로가기(하위 페이지), 우측 프로필 메뉴.
 * docs/08-spaces.md §4 "네비게이션 패턴"을 사용자 스토리로 변환한 E2E.
 * 가계부의 루트(/inner/cashbook)는 대시보드를 렌더한다.
 */
test.describe('전역 헤더 네비게이션', () => {
  test('대시보드 헤더에는 사이드바 토글(햄버거)이 없고 로고와 프로필 메뉴가 있다', async ({
    authedPage,
  }) => {
    await expect(authedPage).toHaveURL(/\/inner\/cashbook$/);
    const header = authedPage.getByTestId('dashboard-header');
    await expect(header.getByTestId('header-logo')).toBeVisible();
    await expect(authedPage.getByTestId('profile-menu-trigger')).toBeVisible();
    await expect(authedPage.getByTestId('sidebar-trigger')).toHaveCount(0);
  });

  test('프로필 메뉴에 튜토리얼·공지사항·의견 보내기·설정·로그아웃이 순서대로 있다', async ({
    authedPage,
  }) => {
    const menu = new ProfileMenuPage(authedPage);
    await menu.open();
    await expect(menu.items).toHaveText([
      '튜토리얼 다시 보기',
      '공지사항',
      '의견 보내기',
      '설정',
      '로그아웃',
    ]);
  });

  test('가계부 하위 페이지에는 로고 대신 뒤로가기가 있다', async ({ authedPage }) => {
    await authedPage.goto('/inner/cashbook/settings');
    await expect(authedPage.getByTestId('header-back')).toBeVisible();
    await expect(authedPage.getByTestId('header-logo')).toHaveCount(0);
  });

  test('전역 하단탭(app-nav)은 존재하지 않는다', async ({ authedPage }) => {
    await expect(authedPage.getByTestId('app-nav')).toHaveCount(0);
  });

  test('온보딩 미완 사용자에게는 프로필 메뉴가 보이지 않는다', async ({ noCoupleAuthedPage }) => {
    // 온보딩 미완 사용자는 AppShell이 렌더되지 않으므로 헤더가 없다
    await expect(noCoupleAuthedPage).toHaveURL(/\/onboarding/);
    await expect(noCoupleAuthedPage.getByTestId('profile-menu-trigger')).toHaveCount(0);
  });
});
