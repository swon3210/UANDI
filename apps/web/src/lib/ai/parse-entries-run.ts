import { z } from 'zod';
import type { Locale } from '@/lib/locale';
import { getOpenAIClient } from './openai';
import { parseEntriesWithModel } from './parse-entries-llm';
import { getAiPreferences } from './preferences-store';
import { getCoupleCurrencyAdmin } from './couple-currency';
import { buildParseRulesSection } from './preferences';
import { reportSettled, type ParseProgressListener } from './parse-progress';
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
  applyCategoryRules,
  keepCardPaymentForAccountOnly,
  mergeSourceKinds,
  type ParsedEntry,
  type ParseResponse,
  type SourceKind,
} from './parse-entries-core';
import { MAX_RECEIPT_IMAGES, type ParseReceiptOutput } from './parse-receipt-core';
import { runParseReceipt } from './parse-receipt-run';

/**
 * 내역 파싱 입력. `/api/ai/parse-entries` 요청 본문이자, 다른 서버 경로(말랑이 대화)가
 * 같은 파싱을 부를 때의 인자다.
 */
export const parseEntriesInputSchema = z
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
    // 첨부 이미지의 분류. 'account'(계좌/통장 내역)면 카드대금 일괄출금을 표시하고,
    // 'card'(카드 사용 내역)면 이미지가 실제 카드 내역인지 검증한다.
    imageKind: z.enum(['account', 'card']).optional(),
    // 과거 내역 기반 "설명 → 카테고리" 힌트(클라이언트가 마지막 내역 기준 3개월에서 추출).
    // 카테고리와 마찬가지로 참고 정보라 어긋난 항목은 버린다(거부하지 않음).
    categoryHints: categoryHintsSchema,
    // true면 목록에 맞는 게 없을 때 새 카테고리를 제안해도 된다(지난 내역 가져오기 전용).
    allowNewCategories: z.boolean().optional(),
    // 나눌 영수증·주문 내역(한 결제를 찍은 1~`MAX_RECEIPT_IMAGES`장). 내역으로 읽지 않고 품목만 읽어 돌려준다
    // — 어느 내역에 쓸지는 화면이 정한다(docs/pages/inner/cashbook-split.md 「3단계」).
    receiptImages: z
      .array(z.string().regex(imageDataUrlRegex, '지원하지 않는 이미지 형식입니다'))
      .max(MAX_RECEIPT_IMAGES)
      .optional(),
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

export type ParseEntriesInput = z.infer<typeof parseEntriesInputSchema>;

export type ParseEntriesOutput = {
  entries: ParsedEntry[];
  /** imageKind를 줬는데 첨부가 그 종류가 아니라고 판단됨 */
  imageKindMismatch: boolean;
  /** allowNewCategories일 때만 */
  suggestedCategories?: ParseResponse['suggestedCategories'];
  /** 읽지 못한 첨부(이미지·PDF 페이지) 수. 일부만 실패하면 읽은 것만 돌려준다 */
  failedCount: number;
  /** 첨부 전체 수 (텍스트만 보냈으면 0) */
  totalCount: number;
  /** 첨부가 카드 내역인지 계좌 내역인지(모델의 판별). 첨부가 없으면 null */
  sourceKind: SourceKind | null;
  /** 나눌 영수증에서 읽은 품목(1개 이상 읽었을 때만) */
  receipt?: ParseReceiptOutput;
  /** receiptImages를 보냈을 때만: 품목을 읽었는지, 없었는지, 호출이 실패했는지 */
  receiptStatus?: 'read' | 'empty' | 'failed';
};

export type ParseEntriesContext = {
  coupleId: string;
  /** 응답(설명·새 카테고리 이름)에 쓸 언어 */
  locale: Locale;
};

const logFailure = (error: unknown) => console.error('[parse-entries] AI 호출 실패:', error);

/**
 * 자연어·영수증·거래 내역을 가계부 내역으로 파싱한다(docs/pages/05-ai-features.md 기능 1).
 *
 * 인증과 사용량 차감은 호출 측이 한다. 아무것도 읽지 못하면(모든 호출 실패 포함) 던지므로,
 * 호출 측은 그때 차감한 사용 횟수를 되돌린다.
 */
export async function runParseEntries(
  context: ParseEntriesContext,
  input: ParseEntriesInput,
  options: {
    /** 첨부를 한 장(쪽) 읽을 때마다 불린다. 첨부가 없으면 불리지 않는다 */
    onProgress?: ParseProgressListener;
  } = {}
): Promise<ParseEntriesOutput> {
  const receiptImages = input.receiptImages ?? [];
  if (receiptImages.length === 0) return parseEntriesOnly(context, input, options);

  // 나눌 영수증은 내역 파싱과 나란히 읽는다. 품목 읽기가 실패해도 내역은 그대로 돌려준다.
  const [output, receipt] = await Promise.all([
    parseEntriesOnly(context, input, options),
    runParseReceipt(context, {
      images: receiptImages,
      type: 'expense',
      categories: input.categories,
    }).catch((error: unknown) => {
      console.error('[parse-entries] 나눌 영수증 읽기 실패:', error);
      return null;
    }),
  ]);
  if (!receipt) return { ...output, receiptStatus: 'failed' };
  if (receipt.items.length === 0) return { ...output, receiptStatus: 'empty' };
  return { ...output, receipt, receiptStatus: 'read' };
}

/** 글과 결제 내역 첨부만 읽는다(영수증으로 표시한 첨부 제외). */
async function parseEntriesOnly(
  context: ParseEntriesContext,
  input: ParseEntriesInput,
  options: { onProgress?: ParseProgressListener }
): Promise<ParseEntriesOutput> {
  const { text, categories, images, pdfs, imageKind, categoryHints, allowNewCategories } = input;
  const today = resolveToday(input.today);
  const hasImages = (images?.length ?? 0) > 0 || (pdfs?.length ?? 0) > 0;
  const categoryNames = categories.map((c) => c.name);
  // 분류 규칙은 목에서도 확정 적용하므로 목 분기보다 먼저 읽는다
  const preferences = await getAiPreferences(context.coupleId);

  /** 호출 결과를 합쳐 응답으로 만든다. 카테고리는 목록과 대조해 정리한다. */
  const finalize = (merged: {
    entries: ParsedEntry[];
    imageKindMismatch: boolean;
    suggested: ParseResponse['suggestedCategories'];
    failedCount: number;
    totalCount: number;
    sourceKind: SourceKind | null;
  }): ParseEntriesOutput => {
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
    const annotated = annotateCategorySource(validated, categoryHints);
    // 사용자 지정 분류 규칙은 모델의 판단보다 앞선다 — 마지막에 확정 적용한다
    const entries = applyCategoryRules(
      annotated,
      preferences.parseEntries.categoryRules,
      categories
    );
    return {
      entries,
      imageKindMismatch: merged.imageKindMismatch,
      suggestedCategories,
      failedCount: merged.failedCount,
      totalCount: merged.totalCount,
      sourceKind: merged.sourceKind,
    };
  };

  if (process.env.USE_AI_MOCK === 'true') {
    const mock = buildMockParseResponse(
      text,
      (images?.length ?? 0) + (pdfs?.length ?? 0),
      imageKind,
      allowNewCategories,
      today
    );
    // 목은 한 번에 다 읽는다. 진행 이벤트의 모양만 실제와 같게 맞춘다
    const mockTotal =
      (images?.length ?? 0) + (pdfs ?? []).reduce((sum, pdf) => sum + pdf.pages.length, 0);
    for (let done = 1; done <= mockTotal; done += 1) options.onProgress?.(done, mockTotal);
    return finalize({
      entries: keepCardPaymentForAccountOnly(mock.entries, imageKind ?? mock.sourceKind),
      imageKindMismatch: mock.imageKindMismatch,
      suggested: mock.suggestedCategories ?? [],
      failedCount: mock.failedCount,
      totalCount: mock.totalCount,
      sourceKind: mock.sourceKind,
    });
  }

  // PDF 페이지는 이미 이미지라 이미지 목록 뒤에 그대로 이어 붙인다.
  const pdfPageImages = (pdfs ?? []).flatMap((pdf) => pdf.pages);

  const currency = await getCoupleCurrencyAdmin(context.coupleId);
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
    locale: context.locale,
  });

  const client = getOpenAIClient();
  const userText = text?.trim() ?? '';

  // 이미지 1장·PDF 1페이지당 1회 호출로 분리해 병렬 실행한다.
  // 여러 장을 한 호출에 넣으면 결과가 MAX_ENTRIES(100건) 하나로 묶여 잘리고 행 누락도 잦다.
  // 텍스트는 첨부가 있으면 첫 호출에 함께 싣고 나머지 호출에는 맥락 메모로만 싣는다
  // (buildAttachmentUserText). 첨부가 없으면 텍스트 단독 호출.
  const attachments = [...(images ?? []), ...pdfPageImages];
  const jobs = hasImages
    ? reportSettled(
        attachments.map((imageUrl, index) =>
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
        ),
        options.onProgress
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

  return finalize({
    // 카드대금 출금 표시는 계좌 내역에서 읽은 것만 남긴다(첨부별로 판단)
    entries: results.flatMap((r) =>
      keepCardPaymentForAccountOnly(r.entries, imageKind ?? r.sourceKind)
    ),
    imageKindMismatch: results.some((r) => r.imageKindMismatch),
    suggested: results.flatMap((r) => r.suggestedCategories),
    failedCount: failures.length,
    totalCount: hasImages ? attachments.length : 0,
    sourceKind: hasImages ? mergeSourceKinds(results.map((r) => r.sourceKind)) : null,
  });
}
