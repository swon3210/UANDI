import { expect, type Page } from '@playwright/test';
import dayjs from 'dayjs';
import { test } from '../fixtures/auth.fixture';
import { createTestUser, seedCashbookEntry, seedUserDocument } from '../helpers/emulator';
import { FIRESTORE_DOCUMENTS } from '../helpers/emulator-hosts';

// .env.test 의 ADMIN_EMAILS 에 등록된 계정
const ADMIN_EMAIL = 'admin@test.com';
const PASSWORD = 'testpassword123';
const PHOTO =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8'><rect width='8' height='8' fill='red'/></svg>";

async function signInAs(page: Page, email: string) {
  await page.evaluate(
    async ({ email, password }) => {
      const w = window as any;
      await w.__auth.signOut();
      await w.__signInWithEmailAndPassword(w.__auth, email, password);
    },
    { email, password: PASSWORD }
  );
  // 로그인 전환이 끝나기 전에 이동하면 미들웨어가 비로그인으로 보고 / 로 돌려보낸다.
  // 커플 없는 계정은 / 에서 온보딩으로 가므로, 온보딩 도착을 전환 완료 신호로 쓴다.
  await page.goto('/');
  await page.waitForURL('**/onboarding', { timeout: 15000 });
}

test.describe('어드민 사용자 현황 (/admin)', () => {
  test('허용 목록에 없는 사용자는 접근 권한이 없다는 안내를 본다', async ({ authedPage }) => {
    await authedPage.goto('/admin');
    await expect(authedPage.getByTestId('admin-forbidden')).toBeVisible();
    await expect(authedPage.getByTestId('admin-user-row')).toHaveCount(0);
  });

  test('허용된 계정은 사용자별 이메일과 기록 건수를 본다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashbookEntry(coupleId, uid, { type: 'expense', amount: 12000 });
    await seedCashbookEntry(coupleId, uid, { type: 'expense', amount: 8000 });
    // 앱에서 바꾼 이름·사진(users 문서)이 Auth 값보다 우선한다
    await seedUserDocument(uid, 'user1@test.com', coupleId, {
      displayName: '민지',
      photoURL: PHOTO,
    });

    const adminUid = await createTestUser(ADMIN_EMAIL, PASSWORD);
    await seedUserDocument(adminUid, ADMIN_EMAIL, null);
    await signInAs(page, ADMIN_EMAIL);
    // 앱을 연 플랫폼 기록(ClientPlatformTracker)이 저장된 뒤에 어드민 데이터를 읽는다
    await expect
      .poll(async () => {
        const res = await fetch(`${FIRESTORE_DOCUMENTS}/users/${adminUid}`, {
          headers: { Authorization: 'Bearer owner' },
        });
        const json = await res.json();
        return Object.keys(json.fields?.clientPlatforms?.mapValue?.fields ?? {});
      })
      .toEqual(['web']);

    await page.goto('/admin');
    await expect(page.getByTestId('admin-users-page')).toBeVisible();

    const row = page.getByTestId('admin-user-row').filter({
      has: page.getByTestId('admin-user-email').getByText('user1@test.com', { exact: true }),
    });
    await expect(row).toBeVisible();
    await expect(row).toContainText('user2@test.com');
    await expect(row.getByTestId('admin-user-entries')).toHaveText('2 / 2');
    await expect(row).toContainText('민지');
    await expect(row.getByTestId('admin-user-avatar').locator('img')).toHaveAttribute('src', PHOTO);

    await expect(page.getByTestId('admin-summary-total')).toContainText('3');

    // 웹으로 앱을 연 기록(clientPlatforms.web)이 플랫폼 칸에 보인다. 한 번도 열지 않은 user2 는 '-'
    const adminRow = page.getByTestId('admin-user-row').filter({
      has: page.getByTestId('admin-user-email').getByText(ADMIN_EMAIL, { exact: true }),
    });
    await expect(adminRow.getByTestId('admin-user-platforms')).toHaveText('웹');
    const user2Row = page.getByTestId('admin-user-row').filter({
      has: page.getByTestId('admin-user-email').getByText('user2@test.com', { exact: true }),
    });
    await expect(user2Row.getByTestId('admin-user-platforms')).toHaveText('-');

    // 기록 많은 순 정렬 → 기록 2건인 user1 이 맨 위
    await page.getByTestId('admin-sort-myEntryCount').click();
    await expect(page.getByTestId('admin-user-email').first()).toHaveText('user1@test.com');

    // 이름 검색 → 일치하는 사용자만
    await page.getByTestId('admin-user-search').fill('민지');
    await expect(page.getByTestId('admin-user-row')).toHaveCount(1);
    await expect(page.getByTestId('admin-user-email')).toHaveText('user1@test.com');
    await expect(page.getByTestId('admin-user-count')).toHaveText('1명 / 전체 3명');

    // 이메일 검색은 커플 상대 이메일도 찾는다 → user2 본인 + user2 가 상대인 user1
    await page.getByTestId('admin-user-search').fill('user2');
    await expect(page.getByTestId('admin-user-row')).toHaveCount(2);

    await page.getByTestId('admin-user-search').fill('없는사람');
    await expect(page.getByTestId('admin-user-row')).toHaveCount(0);
  });

  test('코호트 탭에서 가입 주별 커플 연결·기록 현황을 본다', async ({ authedContext }) => {
    const { page, uid, coupleId } = authedContext;
    await seedCashbookEntry(coupleId, uid, { type: 'expense', amount: 12000 });

    const adminUid = await createTestUser(ADMIN_EMAIL, PASSWORD);
    await seedUserDocument(adminUid, ADMIN_EMAIL, null);
    await signInAs(page, ADMIN_EMAIL);

    await page.goto('/admin');
    await expect(page.getByTestId('admin-users-page')).toBeVisible();
    await page.getByTestId('admin-tab-cohort').click();

    // 세 계정(user1·user2·admin) 모두 방금 가입 → 이번 주 한 줄. 연결은 user1·user2, 기록은 user1 뿐
    const rows = page.getByTestId('admin-cohort-row');
    await expect(rows).toHaveCount(1);
    await expect(rows.getByTestId('admin-cohort-signups')).toHaveText('3');
    await expect(rows.getByTestId('admin-cohort-coupled')).toHaveText('2 (67%)');
    await expect(rows.getByTestId('admin-cohort-recorded')).toHaveText('1 (33%)');
    // 가입한 지 7일이 안 된 사람들이라 활동 비율을 그대로 믿으면 안 되는 줄
    await expect(rows.getByTestId('admin-cohort-observing')).toBeVisible();

    const total = page.getByTestId('admin-cohort-total');
    await expect(total.getByTestId('admin-cohort-signups')).toHaveText('3');
    await expect(total.getByTestId('admin-cohort-coupled')).toHaveText('2 (67%)');

    // 월별로 바꾸면 이번 달 한 줄
    await page.getByTestId('admin-cohort-unit-month').click();
    await expect(rows).toHaveCount(1);
    await expect(rows.getByTestId('admin-cohort-period')).toContainText(dayjs().format('YYYY.MM'));
    await expect(rows.getByTestId('admin-cohort-signups')).toHaveText('3');
  });
});
