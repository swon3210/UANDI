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
// 코스트코 140,000원 내역을 식비 92,000원 + 소비 48,000원으로 나누는 시트를 에뮬레이터 데모 데이터로 찍는다.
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

test('공지 스크린샷: 내역 나누기 시트', async ({ page, context }) => {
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

  // 3) 한 줄을 소비 48,000원으로 떼어 낸다 → 식비 92,000 + 소비 48,000
  //    공지 그림은 한눈에 보여야 해서 영수증 버튼·안내·카테고리 추가 줄은 감추고 품목 목록 없이 찍는다.
  await page.addStyleTag({
    content: `[data-testid="split-receipt-attach"], [data-testid="split-receipt-hint"],
      [data-testid="split-add-row"] { display: none !important; }`,
  });
  await page.getByTestId('split-row').nth(0).getByTestId('split-row-category').click();
  await page.getByRole('option', { name: '소비', exact: true }).click();
  await page.getByTestId('split-row').nth(0).getByTestId('split-row-amount').fill('48000');
  await page.getByTestId('split-remainder-amount').filter({ hasText: '92,000' }).waitFor();
  await page.getByTestId('split-row').nth(0).getByTestId('split-row-amount').blur();
  await page.waitForTimeout(800); // 시트 애니메이션·선택지 닫힘

  // 4) 원래 내역부터 [2건으로 나누기]까지만 잘라 찍는다 → 2x로 축소 저장
  const top = await page.getByTestId('split-source').boundingBox();
  const bottom = await page.getByTestId('split-submit').boundingBox();
  const frame = await sheet.boundingBox();
  if (!top || !bottom || !frame) throw new Error('나누기 시트 요소를 찾지 못했습니다');
  const pad = 16;
  const raw = await page.screenshot({
    clip: {
      x: frame.x,
      y: top.y - pad,
      width: frame.width,
      height: bottom.y + bottom.height + pad - (top.y - pad),
    },
  });
  const scale = await sharp(raw).metadata();
  const dpr = 3; // playwright.screenshots.config.ts deviceScaleFactor
  const width = Math.round(((scale.width ?? 0) / dpr) * OUTPUT_SCALE);
  const out = await sharp(raw).resize({ width }).png({ compressionLevel: 9 }).toBuffer();
  const meta = await sharp(out).metadata();
  await sharp(out).toFile(OUT_FILE);
  console.log(`saved ${OUT_FILE} ${meta.width}x${meta.height}`);
});
