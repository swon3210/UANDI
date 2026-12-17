import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  clearEmulatorData,
  createTestUser,
  seedCashbookEntry,
  seedCoupleWithTwoMembers,
  seedDefaultCategories,
  seedUserDocument,
} from '../helpers/emulator';

// 공지 「내역 나누기」(2026-12-entry-split)용 설명 스크린샷.
// 코스트코 140,000원 내역의 나누기 시트에 영수증을 올려 카테고리별로 채워진 모습을 에뮬레이터 데모 데이터로 찍는다.
// 품목은 AI 목(USE_AI_MOCK)이 돌려주는 고정 값이다(실제 사용자 영수증 아님).
//
// 실행:  cd apps/web && pnpm exec playwright test --config playwright.screenshots.config.ts \
//          e2e/screenshots/announcement-entry-split.screenshots.spec.ts
//        (먼저 `pnpm emulators` 로 에뮬레이터 기동 필요)
// 결과:  apps/web/public/announcements/entry-split.png (CSS 2x로 축소)

const EMAIL_1 = 'user1@test.com';
const EMAIL_2 = 'user2@test.com';
const PASSWORD = 'testpassword123';
const OUT_DIR = join(__dirname, '../../public/announcements');
const OUT_FILE = join(OUT_DIR, 'entry-split.png');
/** 표시 폭(CSS 412px) × 2 — 공지 시트는 최대 448px 폭이라 2x면 충분하다. */
const OUTPUT_SCALE = 2;

// 1x1 PNG — 목은 사진 내용과 상관없이 정해진 품목을 돌려준다(cashbook-split.spec.ts 와 같음)
const RECEIPT_PNG = {
  name: 'receipt.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64'
  ),
};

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

function todayNoonISO(): string {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12, 0, 0).toISOString();
}

test('공지 스크린샷: 영수증으로 채운 내역 나누기 시트', async ({ page, context }) => {
  test.setTimeout(300_000);
  mkdirSync(OUT_DIR, { recursive: true });

  // 1) 데모 커플 + 기본 카테고리 + 코스트코 140,000원 내역
  await clearEmulatorData();
  await context.clearCookies();
  const uid1 = await createTestUser(EMAIL_1, PASSWORD);
  const uid2 = await createTestUser(EMAIL_2, PASSWORD);
  const coupleId = await seedCoupleWithTwoMembers(uid1, uid2);
  await seedUserDocument(uid1, EMAIL_1, coupleId, { displayName: '지수' });
  await seedUserDocument(uid2, EMAIL_2, coupleId, { displayName: '현우' });
  await seedDefaultCategories(coupleId);
  const entryId = await seedCashbookEntry(coupleId, uid1, {
    type: 'expense',
    amount: 140000,
    category: '식비',
    description: '코스트코',
    date: todayNoonISO(),
  });

  // 2) 로그인(투어는 본 것으로) → 내역 → 코스트코 수정 시트 → 나누기 시트
  await context.addInitScript(() => {
    window.localStorage.setItem('moa:tour:v1', 'true');
  });
  await page.goto('/');
  await signIn(page, EMAIL_1, PASSWORD);
  await page.waitForSelector('[data-testid="dashboard-header"]', { timeout: 15000 });

  await page.setViewportSize({ width: 412, height: 1100 });
  await page.goto('/inner/cashbook/history');
  await page.addStyleTag({ content: HIDE_DEV_CHROME });
  await page.getByTestId(`entry-card-${entryId}`).click();
  await page.getByTestId('entry-form-split').click();
  const sheet = page.getByTestId('split-entry-sheet');
  await sheet.waitFor({ state: 'visible' });

  // 3) 영수증을 올려 품목으로 채운다
  await page.getByTestId('split-receipt-file-input').setInputFiles(RECEIPT_PNG);
  await page.getByTestId('split-item').nth(4).waitFor({ timeout: 30000 });
  await page.waitForTimeout(800); // 시트·목록 애니메이션

  // 4) 시트만 잘라 찍는다 → 2x로 축소 저장
  const raw = await sheet.screenshot();
  const scale = await sharp(raw).metadata();
  const dpr = 3; // playwright.screenshots.config.ts deviceScaleFactor
  const width = Math.round(((scale.width ?? 0) / dpr) * OUTPUT_SCALE);
  const out = await sharp(raw).resize({ width }).png({ compressionLevel: 9 }).toBuffer();
  const meta = await sharp(out).metadata();
  await sharp(out).toFile(OUT_FILE);
  console.log(`saved ${OUT_FILE} ${meta.width}x${meta.height}`);
});
