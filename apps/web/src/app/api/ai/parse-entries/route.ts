import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getOpenAIClient } from '@/lib/ai/openai';
import { parseEntriesWithModel } from '@/lib/ai/parse-entries-llm';
import { verifyAuth } from '@/lib/ai/verify-auth';
import { checkAndIncrementUsage, refundUsage } from '@/lib/ai/rate-limit';
import { getAiPreferences } from '@/lib/ai/preferences-store';
import { getCoupleCurrencyAdmin } from '@/lib/ai/couple-currency';
import { buildParseRulesSection } from '@/lib/ai/preferences';
import {
  imageDataUrlRegex,
  MAX_PARSE_TEXT_LENGTH,
  MAX_PDF_PAGES_PER_REQUEST,
  buildSystemPrompt,
  resolveToday,
  categoryHintsSchema,
  parseCategoriesSchema,
  buildAttachmentUserText,
  buildMockParseResponse,
  AllParseCallsFailedError,
  sanitizeSuggestedCategories,
  validateEntryCategories,
  annotateCategorySource,
  logRejectedParseRequest,
  type ParsedEntry,
  type ParseResponse,
} from '@/lib/ai/parse-entries-core';
import { getRequestLocale } from '@/lib/ai/request-locale';

const requestSchema = z
  .object({
    text: z.string().max(MAX_PARSE_TEXT_LENGTH).optional(),
    // 이름 문자열 또는 { name, group, description, examples }. 정리·개수 제한은 스키마가 한다.
    categories: parseCategoriesSchema,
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
    // 카테고리와 마찬가지로 참고 정보라 어긋난 항목은 버린다(거부하지 않음).
    categoryHints: categoryHintsSchema,
    // true면 목록에 맞는 게 없을 때 새 카테고리를 제안해도 된다(지난 내역 가져오기 전용).
    allowNewCategories: z.boolean().optional(),
    // 사용자 기기의 오늘 날짜(YYYY-MM-DD). 서버는 UTC라 이 값을 기준 날짜로 쓴다(resolveToday가 검증).
    // 문자열이 아니면 없는 것으로 본다.
    today: z.string().optional().catch(undefined),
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

const logFailure = (error: unknown) => console.error('[parse-entries] AI 호출 실패:', error);

export async function POST(req: NextRequest) {
  const authResult = await verifyAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  // 응답은 사용자가 보고 있는 언어로(docs/10-i18n.md 「AI 응답 언어」)
  const locale = getRequestLocale(req);

  // 본문이 비었거나 JSON이 아니면(전송 중 끊긴 요청 등) 500 대신 400으로 답한다
  const body: unknown = await req.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    // 어느 필드가 걸렸는지 남긴다(값은 제외). 앱에서는 응답 본문을 볼 수 없어 로그가 유일한 단서다.
    logRejectedParseRequest(body === null ? undefined : parsed.error);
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

  const categoryNames = categories.map((c) => c.name);

  /** 호출 결과를 합쳐 응답으로 만든다. 카테고리는 목록과 대조해 정리한다. */
  const respond = (merged: {
    entries: ParsedEntry[];
    imageKindMismatch: boolean;
    suggested: ParseResponse['suggestedCategories'];
    failedCount: number;
    totalCount: number;
  }) => {
    // 호출별 제안을 이름 기준으로 합치고 정리한다(기존 카테고리와 겹치면 버림)
    const suggestedCategories = allowNewCategories
      ? sanitizeSuggestedCategories(merged.suggested, categoryNames)
      : undefined;
    const validated = validateEntryCategories(
      merged.entries,
      categories,
      (suggestedCategories ?? []).map((s) => s.name)
    );
    // 카테고리 출처를 붙인다 — 클라이언트가 저장해 두고 다음 힌트에서 'ai' 내역을 뺀다.
    const entries = annotateCategorySource(validated, categoryHints);
    return NextResponse.json({
      entries,
      imageKindMismatch: merged.imageKindMismatch,
      suggestedCategories,
      // 읽지 못한 첨부(이미지·PDF 페이지) 수와 전체 수. 일부만 실패하면 읽은 것만 돌려준다.
      failedCount: merged.failedCount,
      totalCount: merged.totalCount,
    });
  };

  try {
    if (process.env.USE_AI_MOCK === 'true') {
      const mock = buildMockParseResponse(
        text,
        (images?.length ?? 0) + (pdfs?.length ?? 0),
        imageKind,
        allowNewCategories,
        today
      );
      return respond({
        entries: mock.entries,
        imageKindMismatch: mock.imageKindMismatch,
        suggested: mock.suggestedCategories ?? [],
        failedCount: mock.failedCount,
        totalCount: mock.totalCount,
      });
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

    const client = getOpenAIClient();
    const userText = text?.trim() ?? '';

    // 이미지 1장·PDF 1페이지당 1회 호출로 분리해 병렬 실행한다.
    // 여러 장을 한 호출에 넣으면 결과가 MAX_ENTRIES(100건) 하나로 묶여 잘리고 행 누락도 잦다.
    // 텍스트는 첨부가 있으면 첫 호출에 함께 싣고 나머지 호출에는 맥락 메모로만 싣는다
    // (buildAttachmentUserText). 첨부가 없으면 텍스트 단독 호출.
    const attachments = [...(images ?? []), ...pdfPageImages];
    const jobs = hasImages
      ? attachments.map((imageUrl, index) =>
          parseEntriesWithModel({
            client,
            systemPrompt,
            imageUrl,
            text: buildAttachmentUserText(userText, index),
            tag: 'parse-entries',
            currency,
            today,
            sourceIndex: index,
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

    // 한 장이 실패해도 나머지는 살린다. 전부 실패했을 때만 오류로 처리한다.
    const settled = await Promise.allSettled(jobs);
    const results = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const failures = settled.flatMap((r) => (r.status === 'rejected' ? [r.reason] : []));
    failures.forEach(logFailure);
    if (results.length === 0) throw new AllParseCallsFailedError();

    return respond({
      entries: results.flatMap((r) => r.entries),
      imageKindMismatch: results.some((r) => r.imageKindMismatch),
      suggested: results.flatMap((r) => r.suggestedCategories),
      failedCount: failures.length,
      totalCount: hasImages ? attachments.length : 0,
    });
  } catch (error) {
    // 호출별 실패는 위에서 이미 남겼다. 그 밖의 오류(설정 조회 등)만 여기서 남긴다.
    if (!(error instanceof AllParseCallsFailedError)) logFailure(error);
    // 아무것도 돌려주지 못했으니 방금 차감한 사용 횟수를 되돌린다.
    await refundUsage(authResult.coupleId);
    return NextResponse.json(
      { error: 'AI 서비스에 일시적인 문제가 발생했습니다' },
      { status: 500 }
    );
  }
}
