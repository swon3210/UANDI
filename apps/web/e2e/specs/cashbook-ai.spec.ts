import path from 'node:path';
import zlib from 'node:zlib';
import { expect, type Page } from '@playwright/test';
import dayjs from 'dayjs';
import { test } from '../fixtures/auth.fixture';
import { CashbookPage } from '../page-objects/CashbookPage';
import {
  seedDefaultCategories,
  seedCashbookEntry,
  getAiUsageCount,
  listEntries,
} from '../helpers/emulator';

// 첨부 테스트용 유효한 1x1 PNG. (0으로 채운 가짜 버퍼는 이미지 압축 단계에서 실패해 썸네일이 뜨지 않는다)
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
function tinyPng(name: string) {
  return { name, mimeType: 'image/png', buffer: Buffer.from(TINY_PNG_BASE64, 'base64') };
}

// 지정한 크기의 단색(회색조) PNG. 긴 스크롤 캡처처럼 큰 이미지가 어떤 크기로 전송되는지 검증할 때 쓴다.
function solidPng(name: string, width: number, height: number) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 0; // 회색조
  // 행마다 필터 바이트(0) + 픽셀(밝은 회색)
  const row = Buffer.alloc(1 + width, 0xee);
  row[0] = 0;
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const buffer = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return { name, mimeType: 'image/png', buffer };
}

/** 로그인한 페이지의 토큰으로 파싱 API를 직접 호출한다(요청 필드의 서버 처리를 검증할 때). */
async function callParseApi(page: Page, body: Record<string, unknown>) {
  return page.evaluate(async (payload) => {
    const w = window as unknown as {
      __auth: { currentUser: { getIdToken: () => Promise<string> } };
    };
    const token = await w.__auth.currentUser.getIdToken();
    const res = await fetch('/api/ai/parse-entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    return (await res.json()) as { entries: { date: string; confidence: number }[] };
  }, body);
}

type RawParseEntry = {
  category: string;
  description: string;
  date: string;
  confidence: number;
  isTransfer?: boolean;
  sourceIndex?: number;
  categorySource?: string;
};

/** callParseApi와 같지만 HTTP 상태와 응답 전체를 함께 돌려준다. */
async function callParseApiRaw(page: Page, body: Record<string, unknown>) {
  return page.evaluate(async (payload) => {
    const w = window as unknown as {
      __auth: { currentUser: { getIdToken: () => Promise<string> } };
    };
    const token = await w.__auth.currentUser.getIdToken();
    const res = await fetch('/api/ai/parse-entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    return { status: res.status, body: await res.json() };
  }, body) as Promise<{
    status: number;
    body: { entries?: RawParseEntry[]; failedCount?: number; totalCount?: number };
  }>;
}

// 가계부 + 버튼은 이제 말랑이 대화로 간다(cashbook-assistant.spec.ts). 자연어·첨부 파싱 입력
// (AiParseInput → 미리보기 시트)은 모바일 플로팅 버블의 빠른 추가 페이지와 지난 내역 가져오기에 남아 있어,
// 파싱 입력·미리보기의 동작은 빠른 추가 페이지에서 검증한다.
async function openQuickAdd(page: Page) {
  await page.goto('/overlay/quick-add');
  await expect(page.getByTestId('ai-parse-input')).toBeVisible();
}

test.describe('자연어 가계부 다건 입력', () => {
  test('1건 입력 → 미리보기 Sheet에 카드 1개 표시 → 모두 추가하면 내역에 반영된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    const aiInput = page.getByTestId('ai-parse-input');
    await expect(aiInput).toBeVisible();

    // 1건 입력 (mock은 줄 수에 비례한 배열 반환)
    await aiInput.fill('점심 김치찌개 9000원');
    await page.getByTestId('ai-parse-submit').click();

    // 미리보기 Sheet가 열리고 카드 1개 표시 (파일의 첫 테스트라 API 라우트 첫 컴파일을 감안한다)
    const previewSheet = page.getByTestId('ai-bulk-preview-sheet');
    await expect(previewSheet).toBeVisible({ timeout: 20000 });
    const cards = page.getByTestId('parsed-entry-card');
    await expect(cards).toHaveCount(1);

    // 모두 추가
    await page.getByTestId('ai-bulk-confirm').click();

    // 미리보기가 닫히고, 내역 화면에 반영된다
    await expect(previewSheet).not.toBeVisible();
    await page.goto('/inner/cashbook/history');
    await expect(page.getByText('김치찌개').first()).toBeVisible();
  });

  test('다건 입력 → 미리보기에 N개 카드 → 1개 토글 OFF 후 추가하면 N-1건이 반영된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // 3줄 입력 → mock은 3건 배열 반환
    const aiInput = page.getByTestId('ai-parse-input');
    await aiInput.fill('점심 김치찌개 9000원\n어제 택시 15000원\n월급 350만원');
    await page.getByTestId('ai-parse-submit').click();

    // 카드 3개 (토글 OFF해도 카드는 화면에 남음)
    const cards = page.getByTestId('parsed-entry-card');
    await expect(cards).toHaveCount(3);

    // 첫 카드 토글 OFF (추가에서 제외)
    await page.getByTestId('parsed-entry-toggle').first().click();
    await expect(cards).toHaveCount(3);
    await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('2건 추가');

    // 추가
    await page.getByTestId('ai-bulk-confirm').click();

    // 미리보기 닫힘
    await expect(page.getByTestId('ai-bulk-preview-sheet')).not.toBeVisible();
  });

  test('10건을 초과하는 다건 입력도 잘리지 않고 미리보기에 모두 표시된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // 12줄 입력 → mock은 구분된 항목 수만큼 entries를 반환한다.
    // (기존엔 최대 10건으로 잘려 한 달치 결산용 스크린샷이 일부만 추가됐음)
    const lines = Array.from({ length: 12 }, (_, i) => `지출항목${i + 1} ${(i + 1) * 1000}원`);
    await page.getByTestId('ai-parse-input').fill(lines.join('\n'));
    await page.getByTestId('ai-parse-submit').click();

    // 미리보기에 12개 카드가 모두 표시되고 전부 추가 대상이 된다.
    await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible();
    await expect(page.getByTestId('parsed-entry-card')).toHaveCount(12);
    await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('12건 추가');
  });

  test('카드 탭 → EntryForm 오버레이로 편집 후 저장 → 미리보기 카드에 수정값 반영', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    const aiInput = page.getByTestId('ai-parse-input');
    await aiInput.fill('점심 김치찌개 9000원');
    await page.getByTestId('ai-parse-submit').click();

    // 첫 카드 탭 → EntryForm 오픈
    await page.getByTestId('parsed-entry-card').first().click();
    const entryFormSheet = page.getByTestId('entry-form-sheet');
    await expect(entryFormSheet).toBeVisible();

    // 금액을 12000으로 수정 후 저장 ('카테고리 추가' 버튼과 겹치지 않게 정확히 '저장' 매칭)
    const amountInput = entryFormSheet.locator('input[name="amount"]');
    await amountInput.fill('12000');
    await entryFormSheet.getByRole('button', { name: '저장', exact: true }).click();

    // 미리보기 카드에 12,000원이 반영됨
    await expect(page.getByTestId('parsed-entry-card').first()).toContainText('12,000');
  });

  test('빈 텍스트로 전송하면 AI 파싱 대신 직접 입력 폼이 열린다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // 빠른 추가 시트에서는 빈 입력 제출이 비활성화 대신 '직접 입력'(수동 폼 열기)로 동작한다.
    const submitBtn = page.getByTestId('ai-parse-submit');
    await expect(submitBtn).toBeEnabled();
    await expect(submitBtn).toHaveAttribute('aria-label', '직접 입력');

    await submitBtn.click();
    await expect(page.getByTestId('entry-form-sheet')).toBeVisible();
  });

  test('영수증 이미지 2장 첨부 → 썸네일 노출 → 제출 → 미리보기에 카드 표시', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // 영수증 이미지 2장 첨부 (buffer로 임시 이미지 생성)
    const fileInput = page.locator('input[type="file"][data-testid="ai-parse-file-input"]');
    await fileInput.setInputFiles([tinyPng('receipt-1.png'), tinyPng('receipt-2.png')]);

    // 썸네일 2개 노출
    await expect(page.getByTestId('ai-parse-thumbnail-0')).toBeVisible();
    await expect(page.getByTestId('ai-parse-thumbnail-1')).toBeVisible();

    // 텍스트 없이도 전송 버튼 활성화
    const submitBtn = page.getByTestId('ai-parse-submit');
    await expect(submitBtn).toBeEnabled();

    // 제출 → mock은 이미지 개수(2)만큼 entries 반환
    await submitBtn.click();

    // 미리보기 Sheet에 카드 2개
    const previewSheet = page.getByTestId('ai-bulk-preview-sheet');
    await expect(previewSheet).toBeVisible();
    await expect(page.getByTestId('parsed-entry-card')).toHaveCount(2);
  });

  test('기존 내역과 중복되는 mock 결과는 중복 배지 + 체크 해제 상태로 표시된다', async ({
    authedContext,
  }) => {
    const { page, coupleId, uid } = authedContext;
    await seedDefaultCategories(coupleId);
    // mock 응답과 동일한 시드 데이터: 오늘 식비 9000원 (김치찌개)
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '김치찌개',
      date: new Date().toISOString(),
    });

    await openQuickAdd(page);

    await page.getByTestId('ai-parse-input').fill('점심 김치찌개 9000원');
    await page.getByTestId('ai-parse-submit').click();

    // 미리보기 시트에 중복 안내 배너 + 카드에 중복 배지 표시
    await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible();
    await expect(page.getByTestId('ai-bulk-duplicate-banner')).toBeVisible();
    await expect(page.getByTestId('parsed-entry-duplicate-badge')).toBeVisible();
    // 어떤 기존 내역과 겹치는지 보여 준다
    await expect(page.getByTestId('parsed-entry-match')).toContainText('김치찌개');

    // 카드는 selected=false → 추가 버튼 "0건 추가" + 비활성화
    const card = page.getByTestId('parsed-entry-card').first();
    await expect(card).toHaveAttribute('data-duplicate', 'true');
    await expect(card).toHaveAttribute('data-selected', 'false');
    const confirmBtn = page.getByTestId('ai-bulk-confirm');
    await expect(confirmBtn).toHaveText('0건 추가');
    await expect(confirmBtn).toBeDisabled();

    // 사용자가 토글을 다시 켜면 "1건 추가"로 살아난다
    await page.getByTestId('parsed-entry-toggle').click();
    await expect(card).toHaveAttribute('data-selected', 'true');
    await expect(confirmBtn).toHaveText('1건 추가');
    await expect(confirmBtn).toBeEnabled();
  });

  test('중복이 아닌 항목은 그대로 체크된 채 유지되어 selectedCount만큼만 추가된다', async ({
    authedContext,
  }) => {
    const { page, coupleId, uid } = authedContext;
    await seedDefaultCategories(coupleId);
    // 3건 중 1건만 중복 (식비 9000원 - 첫 번째 mock 템플릿)
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '김치찌개',
      date: new Date().toISOString(),
    });

    await openQuickAdd(page);

    // 3줄 입력 → mock이 3개 templates 반환
    await page
      .getByTestId('ai-parse-input')
      .fill('점심 김치찌개 9000원\n어제 택시 15000원\n월급 350만원');
    await page.getByTestId('ai-parse-submit').click();

    await expect(page.getByTestId('ai-bulk-duplicate-banner')).toBeVisible();

    // 3개 카드 중 1개만 중복 표시
    const duplicateCards = page.locator('[data-testid="parsed-entry-card"][data-duplicate="true"]');
    await expect(duplicateCards).toHaveCount(1);

    // 버튼은 "2건 추가" (중복 1건 제외)
    await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('2건 추가');
  });

  test('첨부한 썸네일을 X 버튼으로 제거할 수 있다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    const fileInput = page.locator('input[type="file"][data-testid="ai-parse-file-input"]');
    await fileInput.setInputFiles([tinyPng('receipt-1.png'), tinyPng('receipt-2.png')]);

    await expect(page.getByTestId('ai-parse-thumbnail-0')).toBeVisible();
    await expect(page.getByTestId('ai-parse-thumbnail-1')).toBeVisible();

    // 첫 썸네일 제거
    await page.getByTestId('ai-parse-thumbnail-remove-0').click();

    // 남은 썸네일 1개 (index 0만 남음)
    await expect(page.getByTestId('ai-parse-thumbnail-0')).toBeVisible();
    await expect(page.getByTestId('ai-parse-thumbnail-1')).toHaveCount(0);
  });
});

// 지출 패턴 AI 분석은 월 결산 페이지로 이전됨 → cashbook-settlement.spec.ts 참고

// 내역 페이지에서는 말랑이 버튼 자리에 대화 이전의 + 버튼을 둔다(말랑이 대화와 나란히 쓰며 비교한다).
test.describe('내역 페이지의 내역 추가 버튼', () => {
  test('+ 버튼으로 빠른 추가 시트를 열어 입력 → 미리보기 → 저장한다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await page.goto('/inner/cashbook/history');

    await page.getByTestId('history-add-fab').click();
    const sheet = page.getByTestId('quick-add-sheet');
    await expect(sheet).toBeVisible();

    await sheet.getByTestId('ai-parse-input').fill('점심 김치찌개 9000원');
    await sheet.getByTestId('ai-parse-submit').click();

    // 파싱이 끝나면 입력 시트가 닫히고 미리보기 시트가 열린다
    await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible({ timeout: 20000 });
    await expect(sheet).toHaveCount(0);
    await expect(page.getByTestId('parsed-entry-card')).toHaveCount(1);
    await page.getByTestId('ai-bulk-confirm').click();

    // 대화로 넘어가지 않고 내역 페이지에 남아, 저장한 내역이 목록에 보인다
    await expect(page).toHaveURL(/\/inner\/cashbook\/history/);
    await expect.poll(async () => (await listEntries(coupleId)).length).toBe(1);
    await expect(page.getByText('김치찌개').first()).toBeVisible();
  });

  test('미리보기에서 취소하면 입력했던 문장이 채워진 빠른 추가 시트로 돌아온다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await page.goto('/inner/cashbook/history');

    await page.getByTestId('history-add-fab').click();
    const sheet = page.getByTestId('quick-add-sheet');
    await sheet.getByTestId('ai-parse-input').fill('점심 김치찌개 9000원');
    await sheet.getByTestId('ai-parse-submit').click();

    const preview = page.getByTestId('ai-bulk-preview-sheet');
    await expect(preview).toBeVisible({ timeout: 20000 });
    await preview.getByRole('button', { name: '취소' }).click();

    // 처음부터 다시 쓰지 않도록, 입력 시트가 다시 열리고 문장이 남아 있다
    await expect(preview).toHaveCount(0);
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('ai-parse-input')).toHaveValue('점심 김치찌개 9000원');
    expect(await listEntries(coupleId)).toHaveLength(0);
  });

  test('빠른 추가 시트의 직접 입력 버튼으로 수동 입력 폼을 열어 저장한다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await page.goto('/inner/cashbook/history');

    await page.getByTestId('history-add-fab').click();
    await page.getByTestId('quick-add-manual').click();

    const form = page.getByTestId('entry-form-sheet');
    await expect(form).toBeVisible();
    await form.getByLabel('금액').fill('12000');
    await form.getByTestId('category-chip-식비').click();
    await form.getByRole('button', { name: '저장' }).click();

    // 저장하면 폼과 빠른 추가 시트가 함께 닫힌다
    await expect(form).toHaveCount(0);
    await expect(page.getByTestId('quick-add-sheet')).toHaveCount(0);
    await expect.poll(async () => (await listEntries(coupleId)).length).toBe(1);
  });
});

test.describe('과거 내역 기반 카테고리 힌트', () => {
  test('마지막 내역 날짜 기준 3개월 안의 "설명 → 카테고리"만 힌트로 전송된다', async ({
    authedContext,
  }) => {
    const { page, coupleId, uid } = authedContext;
    await seedDefaultCategories(coupleId);

    // 기준점은 "오늘"이 아니라 "가장 최근 내역"이다.
    // 최근 내역이 5개월 전이면 창(window)은 [8개월 전, 5개월 전].
    const monthsAgo = (n: number) => dayjs().subtract(n, 'month').toISOString();
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 5500,
      category: '식비',
      description: '스타벅스 강남점',
      date: monthsAgo(5), // 기준점(가장 최근)
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 12000,
      category: '교통',
      description: '카카오택시',
      date: monthsAgo(7), // 기준점에서 2개월 전 → 포함
    });
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 30000,
      category: '소비',
      description: '옛날가게',
      date: monthsAgo(10), // 기준점에서 5개월 전 → 제외
    });

    await openQuickAdd(page);
    await page.getByTestId('ai-parse-input').fill('스타벅스 강남점 6000원');

    const requestPromise = page.waitForRequest(
      (req) => req.url().includes('/api/ai/parse-entries') && req.method() === 'POST'
    );
    await page.getByTestId('ai-parse-submit').click();
    const request = await requestPromise;
    const body = request.postDataJSON() as {
      categoryHints?: { description: string; category: string }[];
    };

    expect(body.categoryHints).toEqual(
      expect.arrayContaining([
        { description: '스타벅스 강남점', category: '식비' },
        { description: '카카오택시', category: '교통' },
      ])
    );
    expect(body.categoryHints?.map((h) => h.description)).not.toContain('옛날가게');

    // 요청은 정상 처리되어 미리보기가 열린다
    await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible();
  });

  test('내역이 하나도 없으면 힌트 없이(빈 배열) 요청된다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);
    await page.getByTestId('ai-parse-input').fill('점심 9000원');

    const requestPromise = page.waitForRequest(
      (req) => req.url().includes('/api/ai/parse-entries') && req.method() === 'POST'
    );
    await page.getByTestId('ai-parse-submit').click();
    const body = (await requestPromise).postDataJSON() as { categoryHints?: unknown[] };
    expect(body.categoryHints).toEqual([]);
  });
});

test.describe('힌트는 사용자가 정한 카테고리만 배운다', () => {
  /** 빠른 추가로 한 줄을 파싱해 미리보기를 연다. mock은 expense 9000 · 식비 · '김치찌개'를 돌려준다. */
  async function parseOneLine(page: Page) {
    await openQuickAdd(page);
    await page.getByTestId('ai-parse-input').fill('점심 9000원');
    const requestPromise = page.waitForRequest(
      (req) => req.url().includes('/api/ai/parse-entries') && req.method() === 'POST'
    );
    await page.getByTestId('ai-parse-submit').click();
    const body = (await requestPromise).postDataJSON() as {
      categoryHints?: { description: string; category: string }[];
    };
    await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible();
    return body.categoryHints;
  }

  test('AI가 고른 카테고리를 그대로 추가한 내역은 다음 요청의 힌트가 되지 않는다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);

    await parseOneLine(page);
    await page.getByTestId('ai-bulk-confirm').click();
    await expect
      .poll(async () => (await listEntries(coupleId)).map((e) => e.categorySource))
      .toEqual(['ai']);

    expect(await parseOneLine(page)).toEqual([]);
  });

  test('미리보기에서 카테고리를 바꾼 내역은 힌트로 배운다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);

    await parseOneLine(page);
    await page.getByTestId('parsed-entry-card').first().click();
    const entryFormSheet = page.getByTestId('entry-form-sheet');
    await expect(entryFormSheet).toBeVisible();
    await entryFormSheet.getByTestId('category-chip-교통').click();
    await entryFormSheet.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByTestId('parsed-entry-card').first()).toContainText('교통');
    await page.getByTestId('ai-bulk-confirm').click();

    await expect.poll(async () => (await listEntries(coupleId)).length).toBe(1);
    const [saved] = await listEntries(coupleId);
    expect(saved.category).toBe('교통');
    expect(saved.categorySource).toBeUndefined();

    expect(await parseOneLine(page)).toEqual([{ description: '김치찌개', category: '교통' }]);
  });

  test('미리보기에서 금액만 고치면 AI가 고른 카테고리로 남는다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);

    await parseOneLine(page);
    await page.getByTestId('parsed-entry-card').first().click();
    const entryFormSheet = page.getByTestId('entry-form-sheet');
    await expect(entryFormSheet).toBeVisible();
    await entryFormSheet.locator('input[name="amount"]').fill('12000');
    await entryFormSheet.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByTestId('parsed-entry-card').first()).toContainText('12,000');
    await page.getByTestId('ai-bulk-confirm').click();

    await expect
      .poll(async () => (await listEntries(coupleId)).map((e) => e.categorySource))
      .toEqual(['ai']);
  });

  test('힌트와 같은 카테고리로 분류된 내역은 hint로 저장되어 힌트를 이어 간다', async ({
    authedContext,
  }) => {
    const { page, coupleId, uid } = authedContext;
    await seedDefaultCategories(coupleId);
    // 사용자가 직접 정한 과거 내역(금액·날짜가 달라 중복으로 잡히지 않는다)
    const seededId = await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 7000,
      category: '식비',
      description: '김치찌개',
      date: dayjs().subtract(10, 'day').toISOString(),
    });

    expect(await parseOneLine(page)).toEqual([{ description: '김치찌개', category: '식비' }]);
    await page.getByTestId('ai-bulk-confirm').click();

    await expect.poll(async () => (await listEntries(coupleId)).length).toBe(2);
    const added = (await listEntries(coupleId)).find((e) => e.id !== seededId);
    expect(added?.categorySource).toBe('hint');
  });

  test('API는 entry마다 카테고리 출처(categorySource)를 붙인다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await page.goto('/inner/cashbook/history');
    await page.waitForSelector('[data-testid="cashbook-header"]');

    const base = { text: '점심 9000원', categories: ['식비', '교통'] };
    const followed = await callParseApiRaw(page, {
      ...base,
      categoryHints: [{ description: '김치찌개', category: '식비' }],
    });
    expect(followed.body.entries?.[0].categorySource).toBe('hint');

    const differs = await callParseApiRaw(page, {
      ...base,
      categoryHints: [{ description: '김치찌개', category: '교통' }],
    });
    expect(differs.body.entries?.[0].categorySource).toBe('ai');

    const noHints = await callParseApiRaw(page, base);
    expect(noHints.body.entries?.[0].categorySource).toBe('ai');
  });

  test('저장된 내역의 카테고리를 바꾸면 사용자가 정한 내역이 된다', async ({ authedContext }) => {
    const { page, coupleId, uid } = authedContext;
    await seedDefaultCategories(coupleId);
    const entryId = await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '김치찌개',
      categorySource: 'ai',
    });
    const sourceOf = async () =>
      (await listEntries(coupleId)).find((e) => e.id === entryId)?.categorySource;

    const cashbook = new CashbookPage(page);
    await cashbook.goto();

    // 금액만 고치면 출처는 그대로다
    await cashbook.entryCard(entryId).click();
    await cashbook.sheet.waitFor({ state: 'visible' });
    await cashbook.amountInput.clear();
    await cashbook.amountInput.fill('9500');
    await cashbook.saveButton.click();
    await expect(cashbook.entryCard(entryId).getByText('-9,500원')).toBeVisible();
    expect(await sourceOf()).toBe('ai');

    // 카테고리를 바꾸면 출처가 지워진다
    await cashbook.entryCard(entryId).click();
    await cashbook.sheet.waitFor({ state: 'visible' });
    await cashbook.categoryChip('교통').click();
    await cashbook.saveButton.click();
    await expect.poll(sourceOf).toBeUndefined();
    expect((await listEntries(coupleId)).find((e) => e.id === entryId)?.category).toBe('교통');
  });
});

test.describe('이용내역서 PDF 첨부', () => {
  const fixture = (name: string) => path.join(__dirname, '../fixtures/files', name);

  test('PDF도 영수증으로 바꿀 수 있고, 바꾸면 페이지가 pdfs가 아니라 receiptImages로 전송된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    await page.getByTestId('ai-parse-file-input').setInputFiles(fixture('statement.pdf'));
    const chip = page.getByTestId('ai-parse-thumbnail-0');
    await expect(chip).toHaveAttribute('data-purpose', 'entries', { timeout: 15000 });
    await page.getByTestId('ai-parse-thumbnail-purpose-0').click();
    await page.getByTestId('attachment-purpose-receipt').click();
    await expect(chip).toHaveAttribute('data-purpose', 'receipt');

    await page.getByTestId('ai-parse-input').fill('코스트코');
    const requestPromise = page.waitForRequest(
      (req) => req.url().includes('/api/ai/parse-entries') && req.method() === 'POST'
    );
    await page.getByTestId('ai-parse-submit').click();
    const body = (await requestPromise).postDataJSON() as {
      pdfs?: unknown[];
      receiptImages?: string[];
    };
    expect(body.pdfs ?? []).toHaveLength(0);
    expect(body.receiptImages).toHaveLength(1);
    expect(body.receiptImages?.[0]).toMatch(/^data:image\/jpeg;base64,/);
  });

  test('PDF를 첨부하면 파일명 칩이 뜨고, 제출 시 페이지 이미지가 pdfs로 전송된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    await page.getByTestId('ai-parse-file-input').setInputFiles(fixture('statement.pdf'));

    const chip = page.getByTestId('ai-parse-thumbnail-0');
    await expect(chip).toBeVisible({ timeout: 15000 });
    await expect(chip).toHaveAttribute('data-kind', 'pdf');
    await expect(chip).toContainText('statement.pdf');
    await expect(chip).toContainText('1페이지');

    const requestPromise = page.waitForRequest(
      (req) => req.url().includes('/api/ai/parse-entries') && req.method() === 'POST'
    );
    await page.getByTestId('ai-parse-submit').click();
    const body = (await requestPromise).postDataJSON() as {
      images?: string[];
      pdfs?: { name: string; pages: string[] }[];
    };
    expect(body.images).toBeUndefined();
    expect(body.pdfs).toHaveLength(1);
    expect(body.pdfs?.[0].name).toBe('statement.pdf');
    expect(body.pdfs?.[0].pages).toHaveLength(1);
    expect(body.pdfs?.[0].pages[0]).toMatch(/^data:image\/jpeg;base64,/);

    // mock은 PDF 1개 = 1건 → 미리보기 카드 1개
    await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible();
    await expect(page.getByTestId('parsed-entry-card')).toHaveCount(1);
  });

  test('잠긴 PDF는 비밀번호 시트가 뜨고, 틀리면 오류 후 재입력, 맞으면 칩이 추가된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    await page.getByTestId('ai-parse-file-input').setInputFiles(fixture('statement-locked.pdf'));

    const sheet = page.getByTestId('pdf-password-sheet');
    await expect(sheet).toBeVisible({ timeout: 15000 });
    await expect(sheet).toContainText('statement-locked.pdf');

    // 틀린 비밀번호 → 오류 문구와 함께 다시 뜬다
    await page.getByTestId('pdf-password-input').fill('0000');
    await page.getByTestId('pdf-password-submit').click();
    await expect(page.getByTestId('pdf-password-error')).toBeVisible({ timeout: 15000 });

    // 맞는 비밀번호 → 시트 닫히고 PDF 칩 추가
    await page.getByTestId('pdf-password-input').fill('1234');
    await page.getByTestId('pdf-password-submit').click();
    await expect(page.getByTestId('pdf-password-sheet')).not.toBeVisible();
    const chip = page.getByTestId('ai-parse-thumbnail-0');
    await expect(chip).toBeVisible({ timeout: 15000 });
    await expect(chip).toHaveAttribute('data-kind', 'pdf');
  });

  test('잠긴 PDF에서 건너뛰기를 누르면 그 파일만 제외된다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    await page.getByTestId('ai-parse-file-input').setInputFiles(fixture('statement-locked.pdf'));
    await expect(page.getByTestId('pdf-password-sheet')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('pdf-password-cancel').click();

    await expect(page.getByTestId('pdf-password-sheet')).not.toBeVisible();
    await expect(page.getByTestId('ai-parse-thumbnail-0')).toHaveCount(0);
    // 첨부가 없으니 제출 버튼은 "직접 입력" 모드
    await expect(page.getByTestId('ai-parse-submit')).toHaveAttribute('aria-label', '직접 입력');
  });
});

test.describe('기준 날짜(오늘)와 날짜 보정', () => {
  const iso = (d: dayjs.Dayjs) => d.format('YYYY-MM-DD');

  test('사용자 기기의 오늘 날짜가 파싱 요청에 함께 전송된다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);
    await page.getByTestId('ai-parse-input').fill('점심 9000원');

    const requestPromise = page.waitForRequest(
      (req) => req.url().includes('/api/ai/parse-entries') && req.method() === 'POST'
    );
    await page.getByTestId('ai-parse-submit').click();
    const body = (await requestPromise).postDataJSON() as { today?: string };

    // 브라우저(사용자 기기)의 로컬 날짜
    const browserToday = await page.evaluate(() => {
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    });
    expect(body.today).toBe(browserToday);
  });

  test('서버는 요청의 today를 기준 날짜로 쓰고, 서버 날짜와 하루 넘게 다르면 무시한다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // 시간대 차이로 사용자의 오늘이 서버의 내일일 수 있다 → 그대로 기준 날짜가 된다
    const tomorrow = iso(dayjs().add(1, 'day'));
    const shifted = await callParseApi(page, {
      text: '점심 9000원',
      categories: ['식비'],
      today: tomorrow,
    });
    expect(shifted.entries[0].date).toBe(tomorrow);

    // 하루 넘게 어긋난 값은 실제 시간대로는 나올 수 없다 → 서버 날짜로 대체
    const bogus = await callParseApi(page, {
      text: '점심 9000원',
      categories: ['식비'],
      today: iso(dayjs().add(5, 'day')),
    });
    expect(bogus.entries[0].date).toBe(iso(dayjs()));
  });

  test('연도 없이 읽혀 한 달 넘게 미래가 된 날짜는 작년 같은 날로, 가까운 미래는 오늘로 보정된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // mock은 줄에 적힌 YYYY-MM-DD를 모델이 읽은 날짜로 돌려준다.
    // 90일 뒤: 1월에 올린 "12.28"에 올해를 붙인 것과 같은 상황 → 작년으로
    const farFuture = dayjs().add(90, 'day');
    // 10일 뒤: 연도 문제로 보기 어렵다 → 오늘로
    const nearFuture = dayjs().add(10, 'day');
    await page
      .getByTestId('ai-parse-input')
      .fill(`${iso(farFuture)} 스타벅스 5000원\n${iso(nearFuture)} 점심 9000원`);
    await page.getByTestId('ai-parse-submit').click();

    const cards = page.getByTestId('parsed-entry-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText(iso(farFuture.subtract(1, 'year')));
    await expect(cards.nth(1)).toContainText(iso(dayjs()));
  });
});

test.describe('긴 스크린샷 첨부', () => {
  test('세로로 긴 스크롤 캡처는 폭을 유지한 채 전송되고, 일반 사진은 기존처럼 줄어든다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    await page.getByTestId('ai-parse-file-input').setInputFiles([
      solidPng('scroll-capture.png', 1080, 6000), // 폭 1080 유지
      solidPng('very-long-capture.png', 1080, 9000), // 긴 변 6000 상한
      solidPng('receipt-photo.png', 3000, 4000), // 일반 사진: 긴 변 1920
    ]);
    await expect(page.getByTestId('ai-parse-thumbnail-2')).toBeVisible({ timeout: 30000 });

    const requestPromise = page.waitForRequest(
      (req) => req.url().includes('/api/ai/parse-entries') && req.method() === 'POST'
    );
    await page.getByTestId('ai-parse-submit').click();
    const body = (await requestPromise).postDataJSON() as { images: string[] };

    const sizes = await page.evaluate(
      (urls) =>
        Promise.all(
          urls.map(
            (url) =>
              new Promise<{ width: number; height: number }>((resolve, reject) => {
                const img = new Image();
                img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
                img.onerror = () => reject(new Error('이미지를 읽지 못했습니다'));
                img.src = url;
              })
          )
        ),
      body.images
    );

    expect(sizes).toEqual([
      { width: 1080, height: 6000 },
      { width: 720, height: 6000 },
      { width: 1440, height: 1920 },
    ]);
  });
});

test.describe('빈 결과와 일부 실패', () => {
  test('거래를 하나도 찾지 못하면 미리보기를 열지 않고 안내하며, 입력은 그대로 남는다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // mock 신호: 텍스트에 '내역없음'이 있으면 빈 entries (안내문만 있는 페이지와 같은 상황)
    const input = page.getByTestId('ai-parse-input');
    await input.fill('내역없음');
    await page.getByTestId('ai-parse-submit').click();

    await expect(page.getByTestId('ai-parse-empty')).toBeVisible();
    await expect(page.getByTestId('ai-bulk-preview-sheet')).toHaveCount(0);
    await expect(input).toHaveValue('내역없음');
  });

  test('첨부 일부만 읽지 못하면 읽은 내역으로 미리보기를 열고 몇 장이 빠졌는지 알린다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // mock 신호: '일부실패' → 마지막 첨부 1장 실패
    await page
      .getByTestId('ai-parse-file-input')
      .setInputFiles([tinyPng('page-1.png'), tinyPng('page-2.png')]);
    await expect(page.getByTestId('ai-parse-thumbnail-1')).toBeVisible();
    await page.getByTestId('ai-parse-input').fill('일부실패');
    await page.getByTestId('ai-parse-submit').click();

    // 텍스트 1건 + 첨부 2장 중 1장
    await expect(page.getByTestId('ai-bulk-preview-sheet')).toBeVisible();
    await expect(page.getByTestId('parsed-entry-card')).toHaveCount(2);
    await expect(page.getByText('첨부 2장 중 1장은 읽지 못했어요')).toBeVisible();
  });

  test('전부 실패하면 오류를 돌려주고 일일 사용 횟수는 차감하지 않는다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    const ok = await callParseApiRaw(page, { text: '점심 9000원', categories: ['식비'] });
    expect(ok.status).toBe(200);
    expect(await getAiUsageCount(coupleId)).toBe(1);

    // mock 신호: '전체실패' → 모든 호출 실패
    const failed = await callParseApiRaw(page, { text: '전체실패', categories: ['식비'] });
    expect(failed.status).toBe(500);
    expect(await getAiUsageCount(coupleId)).toBe(1);
  });

  test('1000자를 넘는 텍스트는 보내지 않고 길이를 안내한다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    let requested = false;
    page.on('request', (req) => {
      if (req.url().includes('/api/ai/parse-entries')) requested = true;
    });
    await page.getByTestId('ai-parse-input').fill('가'.repeat(1001));
    await page.getByTestId('ai-parse-submit').click();

    await expect(page.getByText('한 번에 1000자까지 입력할 수 있어요')).toBeVisible();
    expect(requested).toBe(false);
  });
});

test.describe('카테고리 전달과 검증', () => {
  test('카테고리는 이름뿐 아니라 수입/지출 구분과 함께 전송된다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);
    await page.getByTestId('ai-parse-input').fill('점심 9000원');

    const requestPromise = page.waitForRequest(
      (req) => req.url().includes('/api/ai/parse-entries') && req.method() === 'POST'
    );
    await page.getByTestId('ai-parse-submit').click();
    const body = (await requestPromise).postDataJSON() as {
      categories: { name: string; group: string }[];
    };

    expect(body.categories).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: '식비', group: 'expense' }),
        expect.objectContaining({ name: '정기급여', group: 'income' }),
      ])
    );
  });

  test('목록에 없는 카테고리·구분이 어긋난 카테고리는 신뢰도를 낮추고, 표기만 다른 이름은 목록 이름으로 맞춘다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // mock의 첫 entry는 expense · '식비' · confidence 0.95
    const unknown = await callParseApiRaw(page, {
      text: '점심 9000원',
      categories: [{ name: '교통', group: 'expense' }],
    });
    expect(unknown.body.entries?.[0].confidence).toBeLessThanOrEqual(0.5);

    const wrongGroup = await callParseApiRaw(page, {
      text: '점심 9000원',
      categories: [{ name: '식비', group: 'income' }],
    });
    expect(wrongGroup.body.entries?.[0].confidence).toBeLessThanOrEqual(0.5);

    const spaced = await callParseApiRaw(page, { text: '점심 9000원', categories: ['식 비'] });
    expect(spaced.body.entries?.[0].category).toBe('식 비');
    expect(spaced.body.entries?.[0].confidence).toBe(0.95);
  });
});

test.describe('요청 검증 — 참고 정보는 거부하지 않는다', () => {
  test('카테고리·힌트의 형식이 어긋나도 400이 아니라 정리해서 파싱한다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await page.goto('/inner/cashbook/history');
    await page.waitForSelector('[data-testid="cashbook-header"]');

    // 실제 계정에서 나올 수 있는 어긋난 문서들: group이 null, 이름 없음, 설명·예시가 다른 타입
    const brokenCategories = await callParseApiRaw(page, {
      text: '점심 9000원',
      categories: [
        { name: '식비', group: null, description: null, examples: null },
        { group: 'expense' },
        { name: '교통', group: 'saving', examples: ['버스', 7] },
        null,
      ],
    });
    expect(brokenCategories.status).toBe(200);
    expect(brokenCategories.body.entries?.[0].category).toBe('식비');

    const tooMany = await callParseApiRaw(page, {
      text: '점심 9000원',
      categories: ['식비', ...Array.from({ length: 300 }, (_, i) => `카테고리${i}`)],
    });
    expect(tooMany.status).toBe(200);

    const brokenHints = await callParseApiRaw(page, {
      text: '점심 9000원',
      categories: ['식비'],
      categoryHints: [
        { description: '김치찌개', category: '식비' },
        { description: null, category: '식비' },
        ...Array.from({ length: 150 }, (_, i) => ({ description: `가게${i}`, category: '식비' })),
      ],
      today: 20261202,
    });
    expect(brokenHints.status).toBe(200);
    expect(brokenHints.body.entries?.[0].categorySource).toBe('hint');
  });

  test('입력 자체가 잘못되면 여전히 400으로 거부한다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await page.goto('/inner/cashbook/history');
    await page.waitForSelector('[data-testid="cashbook-header"]');

    const tooLong = await callParseApiRaw(page, { text: '가'.repeat(1001), categories: ['식비'] });
    expect(tooLong.status).toBe(400);

    const badImage = await callParseApiRaw(page, {
      categories: ['식비'],
      images: ['data:text/html;base64,AAAA'],
    });
    expect(badImage.status).toBe(400);

    const empty = await callParseApiRaw(page, { text: '   ', categories: ['식비'] });
    expect(empty.status).toBe(400);
  });
});

test.describe('송금·이미지 종류 표시', () => {
  test('송금으로 판단된 내역은 송금 배지와 확인 안내가 붙고, 추가 대상에는 그대로 남는다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // mock 신호: 줄에 '송금'이 있으면 isTransfer
    await page.getByTestId('ai-parse-input').fill('엄마 송금 50000원\n택시 15000원');
    await page.getByTestId('ai-parse-submit').click();

    const cards = page.getByTestId('parsed-entry-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0).getByTestId('parsed-entry-transfer-badge')).toBeVisible();
    await expect(cards.nth(1).getByTestId('parsed-entry-transfer-badge')).toHaveCount(0);
    await expect(cards.nth(0)).toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('ai-bulk-review-banner')).toBeVisible();
    await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('2건 추가');
  });

  test('카드대금 출금은 카드대금 배지와 안내가 붙고, 기본으로 추가에서 빠진다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // mock 신호: 줄에 '카드대금'이 있으면 isCardPayment. 카드대금 표시는 계좌 내역에서만 남으므로
    // 첨부를 올리고 텍스트에 '계좌'를 넣어 계좌 내역으로 만든다(첨부에서 1건이 더 나온다)
    await page.getByTestId('ai-parse-file-input').setInputFiles([tinyPng('account.png')]);
    await page.getByTestId('ai-parse-input').fill('계좌 신한카드 카드대금 500000원\n택시 15000원');
    await page.getByTestId('ai-parse-submit').click();

    const cards = page.getByTestId('parsed-entry-card');
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0).getByTestId('parsed-entry-card-payment-badge')).toBeVisible();
    await expect(cards.nth(0)).toHaveAttribute('data-selected', 'false');
    await expect(cards.nth(1)).toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('ai-bulk-card-payment-banner')).toBeVisible();
    await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('2건 추가');

    await cards.nth(0).getByTestId('parsed-entry-toggle').click();
    await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('3건 추가');
  });

  test('계좌 내역이 아니면 카드대금 표시가 붙지 않고 기본으로 추가된다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // 글로만 적은 내역 — 모델이 카드대금이라고 표시해도 계좌 내역이 아니라 표시를 지운다
    await page.getByTestId('ai-parse-input').fill('쿠팡 카드대금 5400원\n택시 15000원');
    await page.getByTestId('ai-parse-submit').click();

    const cards = page.getByTestId('parsed-entry-card');
    await expect(cards).toHaveCount(2);
    await expect(page.getByTestId('parsed-entry-card-payment-badge')).toHaveCount(0);
    await expect(page.getByTestId('ai-bulk-card-payment-banner')).toHaveCount(0);
    await expect(cards.nth(0)).toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('2건 추가');
  });

  test('카드 내역으로 올렸는데 다른 종류로 판단되면 알려준다', async ({ authedContext }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await page.goto('/inner/cashbook/import');
    await expect(page.getByTestId('import-step')).toHaveAttribute('data-step', '1');

    // 기본 선택은 카드. mock 신호: 카드인데 텍스트에 'mismatch'가 있으면 불일치
    await page.getByTestId('ai-parse-input').fill('mismatch 점심 9000원');
    await page.getByTestId('ai-parse-submit').click();

    await expect(page.getByText('선택한 내역 종류와 다른 이미지 같아요')).toBeVisible();
  });
});

test.describe('중복 감지 보강', () => {
  const daysAgo = (n: number) => dayjs().subtract(n, 'day').toISOString();

  test('하루 차이 같은 금액이라도 설명이 다르면 추가 대상에 두고 비슷한 내역으로만 표시한다', async ({
    authedContext,
  }) => {
    const { page, coupleId, uid } = authedContext;
    await seedDefaultCategories(coupleId);
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '회식',
      date: daysAgo(1),
    });
    await openQuickAdd(page);

    // mock: 오늘 · expense 9000 · '김치찌개'
    await page.getByTestId('ai-parse-input').fill('점심 김치찌개 9000원');
    await page.getByTestId('ai-parse-submit').click();

    const card = page.getByTestId('parsed-entry-card').first();
    await expect(card.getByTestId('parsed-entry-similar-badge')).toBeVisible();
    await expect(card).toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('ai-bulk-review-banner')).toBeVisible();
    await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('1건 추가');
  });

  test('하루 차이 같은 금액에 설명까지 같으면 중복으로 보고 제외한다 (승인일·매입일 차이)', async ({
    authedContext,
  }) => {
    const { page, coupleId, uid } = authedContext;
    await seedDefaultCategories(coupleId);
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '김치찌개',
      date: daysAgo(1),
    });
    await openQuickAdd(page);

    await page.getByTestId('ai-parse-input').fill('점심 김치찌개 9000원');
    await page.getByTestId('ai-parse-submit').click();

    const card = page.getByTestId('parsed-entry-card').first();
    await expect(card.getByTestId('parsed-entry-duplicate-badge')).toBeVisible();
    await expect(card).toHaveAttribute('data-selected', 'false');
  });

  test('기존 내역 1건은 새 내역 1건하고만 짝지어, 같은 날 같은 금액 두 건 중 한 건은 추가된다', async ({
    authedContext,
  }) => {
    const { page, coupleId, uid } = authedContext;
    await seedDefaultCategories(coupleId);
    await seedCashbookEntry(coupleId, uid, {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '김치찌개',
      date: new Date().toISOString(),
    });
    await openQuickAdd(page);

    // mock: 4줄이면 1·4번째가 모두 오늘 · 9000 · 김치찌개
    await page
      .getByTestId('ai-parse-input')
      .fill('김치찌개 9000원\n택시 15000원\n월급 350만원\n김치찌개 9000원');
    await page.getByTestId('ai-parse-submit').click();

    await expect(page.getByTestId('parsed-entry-card')).toHaveCount(4);
    await expect(
      page.locator('[data-testid="parsed-entry-card"][data-duplicate="true"]')
    ).toHaveCount(1);
    await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('3건 추가');
  });

  test('겹쳐 찍은 스크린샷에서 같은 내역이 두 번 나오면 뒤의 것을 제외한다', async ({
    authedContext,
  }) => {
    const { page, coupleId } = authedContext;
    await seedDefaultCategories(coupleId);
    await openQuickAdd(page);

    // mock 신호: '겹쳐찍음' → 첨부마다 같은 내역(오늘 · 택시 15000)
    await page
      .getByTestId('ai-parse-file-input')
      .setInputFiles([tinyPng('capture-1.png'), tinyPng('capture-2.png')]);
    await expect(page.getByTestId('ai-parse-thumbnail-1')).toBeVisible();
    await page.getByTestId('ai-parse-input').fill('겹쳐찍음');
    await page.getByTestId('ai-parse-submit').click();

    const cards = page.getByTestId('parsed-entry-card');
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(1)).toHaveAttribute('data-selected', 'true');
    await expect(cards.nth(2).getByTestId('parsed-entry-batch-badge')).toBeVisible();
    // 어느 첨부의 어떤 내역과 겹쳤는지 보여 준다
    await expect(cards.nth(2).getByTestId('parsed-entry-match')).toContainText('1번째 장 · 택시');

    // 그 줄을 누르면 양쪽을 나란히 보는 비교 시트가 열리고, 거기서 추가 대상으로 되돌릴 수 있다
    await cards.nth(2).getByTestId('parsed-entry-match').click();
    const compare = page.getByTestId('duplicate-compare-sheet');
    await expect(compare.getByTestId('duplicate-compare-new')).toContainText('택시');
    await expect(compare.getByTestId('duplicate-compare-matched')).toContainText(
      '1번째 장에서 읽은 내역'
    );
    await compare.getByTestId('duplicate-compare-include').click();
    await expect(compare).toBeHidden();
    await expect(cards.nth(2)).toHaveAttribute('data-selected', 'true');
    await cards.nth(2).getByTestId('parsed-entry-toggle').click();
    await expect(cards.nth(2)).toHaveAttribute('data-selected', 'false');
    await expect(page.getByTestId('ai-bulk-confirm')).toHaveText('2건 추가');
  });
});
