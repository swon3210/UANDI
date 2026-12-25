import { type Page, type Locator } from '@playwright/test';

/**
 * 헤더 우측 프로필 메뉴 POM.
 * 공지사항·의견 보내기·설정·로그아웃으로 가는 전역 진입점을 캡슐화한다.
 */
export class ProfileMenuPage {
  readonly page: Page;
  readonly trigger: Locator;
  readonly items: Locator;
  readonly announcements: Locator;
  readonly feedback: Locator;
  readonly settings: Locator;
  readonly logout: Locator;

  constructor(page: Page) {
    this.page = page;
    this.trigger = page.getByTestId('profile-menu-trigger');
    this.items = page.getByRole('menuitem');
    this.announcements = page.getByTestId('menu-announcements');
    this.feedback = page.getByTestId('menu-feedback');
    this.settings = page.getByTestId('menu-settings');
    this.logout = page.getByTestId('menu-logout');
  }

  /** 프로필 메뉴를 열고 항목이 보일 때까지 대기한다. */
  async open() {
    await this.trigger.click();
    await this.settings.waitFor({ state: 'visible' });
  }
}
