import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  clearEmulatorData,
  createTestUser,
  seedCoupleWithTwoMembers,
  seedDefaultCategories,
  seedUserDocument,
} from '../helpers/emulator';

// 공지 「말랑이에게 말하면 내역을 적어 줘요」(2026-12-mallang-chat)용 설명 스크린샷.
// 말랑이 대화에 한 줄을 보내 내역이 적힌 모습을 에뮬레이터 데모 데이터 + AI 목으로 찍는다.
//
// 실행:  cd apps/web && pnpm exec playwright test --config playwright.screenshots.config.ts \
//          e2e/screenshots/announcement-mallang-chat.screenshots.spec.ts
//        (먼저 `pnpm emulators` 로 에뮬레이터 기동 필요)
// 결과:  apps/web/public/announcements/mallang-chat.png (CSS 2x로 축소)

const EMAIL_1 = 'user1@test.com';
const EMAIL_2 = 'user2@test.com';
const PASSWORD = 'testpassword123';
const OUT_DIR = join(__dirname, '../../public/announcements');
const OUT_FILE = join(OUT_DIR, 'mallang-chat.png');
/** 표시 폭(CSS 412px) × 2 — 공지 시트는 최대 448px 폭이라 2x면 충분하다. */
const OUTPUT_SCALE = 2;

async function signIn(page: Page, email: string, password: string) {
  await page.waitForFunction(
    () => typeof (window as any).__signInWithEmailAndPassword === 'function',
    { timeout: 10000 }
  );
  await page.evaluate(
    async ({ email, password }) => {
      const w = window as any;
      await w.__signInWithEmailAndPassword(w.__auth, email, password);
    },
    { email, password }
  );
}

const HIDE_DEV_CHROME = `
  nextjs-portal, [data-next-badge-root], [data-nextjs-toast], #__next-build-watcher,
  [data-sonner-toaster] {
    display: none !important;
  }
`;

test('공지 스크린샷: 말랑이 대화로 내역 적기', async ({ page, context }) => {
  test.setTimeout(300_000);
  mkdirSync(OUT_DIR, { recursive: true });

  // 1) 데모 커플 + 기본 카테고리
  await clearEmulatorData();
  await context.clearCookies();
  const uid1 = await createTestUser(EMAIL_1, PASSWORD);
  const uid2 = await createTestUser(EMAIL_2, PASSWORD);
  const coupleId = await seedCoupleWithTwoMembers(uid1, uid2);
  await seedUserDocument(uid1, EMAIL_1, coupleId, { displayName: '지수' });
  await seedUserDocument(uid2, EMAIL_2, coupleId, { displayName: '현우' });
  await seedDefaultCategories(coupleId);

  // 2) 로그인(투어는 본 것으로) → 말랑이 대화 → 한 줄 보내기
  await context.addInitScript(() => {
    window.localStorage.setItem('moa:tour:v1', 'true');
  });
  await page.goto('/');
  await signIn(page, EMAIL_1, PASSWORD);
  await page.waitForSelector('[data-testid="dashboard-header"]', { timeout: 15000 });

  // 말풍선·카드·입력창이 한 화면에 들어오는 높이
  await page.setViewportSize({ width: 412, height: 560 });
  await page.goto('/inner/cashbook/assistant');
  await page.addStyleTag({ content: HIDE_DEV_CHROME });
  await page.getByTestId('assistant-input').fill('점심 김치찌개 9000원');
  await page.getByTestId('assistant-send').click();
  await page
    .locator('[data-testid="saved-entries-card"][data-status="saved"]')
    .waitFor({ timeout: 60000 });
  await page.waitForTimeout(800); // 글자 흘러나오는 효과·스크롤이 끝나길 기다린다

  // 3) 화면 전체를 찍어 2x로 축소 저장
  const raw = await page.screenshot();
  const scale = await sharp(raw).metadata();
  const dpr = 3; // playwright.screenshots.config.ts deviceScaleFactor
  const width = Math.round(((scale.width ?? 0) / dpr) * OUTPUT_SCALE);
  const out = await sharp(raw).resize({ width }).png({ compressionLevel: 9 }).toBuffer();
  const meta = await sharp(out).metadata();
  await sharp(out).toFile(OUT_FILE);
  console.log(`saved ${OUT_FILE} ${meta.width}x${meta.height}`);
});
