import { expect } from '@playwright/test';
import { test } from '../fixtures/auth.fixture';
import { CommunityPage } from '../page-objects/CommunityPage';

// 커뮤니티 기능은 접근을 막아 둔 상태(src/lib/disabled-features.ts). 다시 열 때 이 줄을 지운다.
test.skip(true, '커뮤니티 기능 접근 차단 중');

test.describe('커뮤니티 셸·네비게이션', () => {
  test('/community 진입 시 헤더와 빈 상태가 표시된다', async ({ authedPage }) => {
    const community = new CommunityPage(authedPage);
    await community.goto();
    await expect(community.header).toBeVisible();
    await expect(community.emptyState).toBeVisible();
  });

  test('커뮤니티 공간 톤(data-space=community)이 적용된다', async ({ authedPage }) => {
    const community = new CommunityPage(authedPage);
    await community.goto();
    await expect(community.spaceRoot).toBeVisible();
  });
});
