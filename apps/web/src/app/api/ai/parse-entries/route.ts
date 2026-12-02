import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getOpenAIClient } from '@/lib/ai/openai';
import { parseEntriesWithModel } from '@/lib/ai/parse-entries-llm';
import { verifyAuth } from '@/lib/ai/verify-auth';
import { checkAndIncrementUsage } from '@/lib/ai/rate-limit';
import { getAiPreferences } from '@/lib/ai/preferences-store';
import { getCoupleCurrencyAdmin } from '@/lib/ai/couple-currency';
import { buildParseRulesSection } from '@/lib/ai/preferences';
import {
  imageDataUrlRegex,
  MAX_PDF_PAGES_PER_REQUEST,
  buildSystemPrompt,
  resolveToday,
  categoryHintsSchema,
  buildMockParseResponse,
  sanitizeSuggestedCategories,
  type ParsedEntry,
} from '@/lib/ai/parse-entries-core';
import { getRequestLocale } from '@/lib/ai/request-locale';

const requestSchema = z
  .object({
    text: z.string().max(1000).optional(),
    categories: z.array(z.string()),
    images: z
      .array(z.string().regex(imageDataUrlRegex, '지원하지 않는 이미지 형식입니다'))
      .max(10)
      .optional(),
    // 이용내역서 PDF. 클라이언트가 pdf.js로(잠긴 파일은 비밀번호로 열어) 페이지를 이미지로
    // 렌더링해 보낸다. 서버는 각 페이지를 이미지 1장과 동일하게(페이지당 1회 호출) 파싱한다.
    pdfs: z
      .array(
        z.object({
          name: z.string().max(200),
          pages: z
            .array(z.string().regex(imageDataUrlRegex, '지원하지 않는 이미지 형식입니다'))
            .min(1),
        })
      )
      .max(3)
      .optional(),
    // 첨부 이미지의 분류. 'account'(계좌/통장 내역)면 카드대금 일괄출금을 제외하고,
    // 'card'(카드 사용 내역)면 이미지가 실제 카드 내역인지 검증한다.
    imageKind: z.enum(['account', 'card']).optional(),
    // 과거 내역 기반 "설명 → 카테고리" 힌트(클라이언트가 마지막 내역 기준 3개월에서 추출).
    categoryHints: categoryHintsSchema.optional(),
    // true면 목록에 맞는 게 없을 때 새 카테고리를 제안해도 된다(지난 내역 가져오기 전용).
    allowNewCategories: z.boolean().optional(),
    // 사용자 기기의 오늘 날짜(YYYY-MM-DD). 서버는 UTC라 이 값을 기준 날짜로 쓴다(resolveToday가 검증).
    today: z.string().max(10).optional(),
  })
  .refine(
    (data) =>
      (data.text?.trim().length ?? 0) > 0 ||
      (data.images?.length ?? 0) > 0 ||
      (data.pdfs?.length ?? 0) > 0,
    { message: '텍스트, 이미지, PDF 중 하나는 반드시 포함되어야 합니다' }
  )
  .refine(
    (data) =>
      (data.pdfs ?? []).reduce((sum, pdf) => sum + pdf.pages.length, 0) <=
      MAX_PDF_PAGES_PER_REQUEST,
    { message: `PDF는 한 번에 총 ${MAX_PDF_PAGES_PER_REQUEST}페이지까지 분석할 수 있어요` }
  );

export async function POST(req: NextRequest) {
  const authResult = await verifyAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  // 응답은 사용자가 보고 있는 언어로(docs/10-i18n.md 「AI 응답 언어」)
  const locale = getRequestLocale(req);

  const body = await req.json();
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: '잘못된 요청입니다', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const allowed = await checkAndIncrementUsage(authResult.coupleId);
  if (!allowed) {
    return NextResponse.json({ error: '일일 사용 한도를 초과했습니다' }, { status: 429 });
  }

  const { text, categories, images, pdfs, imageKind, categoryHints, allowNewCategories } =
    parsed.data;
  const today = resolveToday(parsed.data.today);
  const hasImages = (images?.length ?? 0) > 0 || (pdfs?.length ?? 0) > 0;

  if (process.env.USE_AI_MOCK === 'true') {
    return NextResponse.json(
      buildMockParseResponse(
        text,
        (images?.length ?? 0) + (pdfs?.length ?? 0),
        imageKind,
        allowNewCategories,
        today
      )
    );
  }

  // PDF 페이지는 이미 이미지라 이미지 목록 뒤에 그대로 이어 붙인다.
  const pdfPageImages = (pdfs ?? []).flatMap((pdf) => pdf.pages);

  const [preferences, currency] = await Promise.all([
    getAiPreferences(authResult.coupleId),
    getCoupleCurrencyAdmin(authResult.coupleId),
  ]);
  const customRulesSection = buildParseRulesSection(preferences.parseEntries);

  const systemPrompt = buildSystemPrompt({
    categories,
    imageKind,
    hasImages,
    today,
    todayYear: Number(today.slice(0, 4)),
    customRulesSection,
    categoryHints,
    allowNewCategories,
    currency,
    locale,
  });

  try {
    const client = getOpenAIClient();
    const userText = text?.trim() ?? '';

    // 이미지 1장·PDF 1페이지당 1회 호출로 분리해 병렬 실행한다.
    // 여러 장을 한 호출에 넣으면 결과가 MAX_ENTRIES(100건) 하나로 묶여 잘리고 행 누락도 잦다.
    // 텍스트는 첨부가 있으면 첫 호출에 함께 싣고(같은 맥락), 없으면 단독 호출한다.
    const attachments = [...(images ?? []), ...pdfPageImages];
    const jobs = hasImages
      ? attachments.map((imageUrl, index) =>
          parseEntriesWithModel({
            client,
            systemPrompt,
            imageUrl,
            text: index === 0 && userText ? userText : '첨부된 내역을 파싱해줘.',
            tag: 'parse-entries',
            currency,
            today,
          })
        )
      : [
          parseEntriesWithModel({
            client,
            systemPrompt,
            text: userText,
            tag: 'parse-entries',
            currency,
            today,
          }),
        ];

    const results = await Promise.all(jobs);

    const entries: ParsedEntry[] = results.flatMap((r) => r.entries);
    const imageKindMismatch = results.some((r) => r.imageKindMismatch);
    // 호출별 제안을 이름 기준으로 합치고 정리한다(기존 카테고리와 겹치면 버림)
    const suggestedCategories = allowNewCategories
      ? sanitizeSuggestedCategories(
          results.flatMap((r) => r.suggestedCategories),
          categories
        )
      : undefined;

    return NextResponse.json({ entries, imageKindMismatch, suggestedCategories });
  } catch (error) {
    console.error('[parse-entries] AI 호출 실패:', error);
    return NextResponse.json(
      { error: 'AI 서비스에 일시적인 문제가 발생했습니다' },
      { status: 500 }
    );
  }
}
