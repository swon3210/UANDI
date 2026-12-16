import { z } from 'zod';
import {
  ASSISTANT_HISTORY_MAX,
  ASSISTANT_MESSAGE_MAX,
  CATEGORY_SUB_GROUPS,
  type AssistantRequest,
} from '@/lib/assistant/protocol';
import {
  categoryHintsSchema,
  imageDataUrlRegex,
  MAX_PARSE_CATEGORIES,
  MAX_PDF_PAGES_PER_REQUEST,
} from './parse-entries-core';
import { MAX_RECEIPT_IMAGES } from './parse-receipt-core';

const imageDataUrl = z.string().regex(imageDataUrlRegex, '지원하지 않는 이미지 형식입니다');

/** `/api/ai/assistant` 요청 본문. 첨부 상한은 내역 파싱(`parseEntriesInputSchema`)과 같다. */
export const assistantRequestSchema = z
  .object({
    message: z.string().max(ASSISTANT_MESSAGE_MAX),
    history: z
      .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(2000) }))
      .max(ASSISTANT_HISTORY_MAX),
    categories: z
      .array(
        z.object({
          name: z.string().max(200),
          group: z.enum(['income', 'expense']),
          subGroup: z.enum(CATEGORY_SUB_GROUPS),
          parentName: z.string().max(200).nullable(),
          description: z.string().max(500).optional(),
          examples: z.array(z.string().max(200)).max(50).optional(),
        })
      )
      .max(MAX_PARSE_CATEGORIES),
    images: z.array(imageDataUrl).max(10).optional(),
    pdfs: z
      .array(z.object({ name: z.string().max(200), pages: z.array(imageDataUrl).min(1) }))
      .max(3)
      .optional(),
    // 나눌 영수증(한 결제). 내역으로 읽지 않고 품목만 읽는다
    receiptImages: z.array(imageDataUrl).max(MAX_RECEIPT_IMAGES).optional(),
    // 참고 정보라 어긋난 항목은 버린다(거부하지 않음)
    categoryHints: categoryHintsSchema.optional(),
    // 문자열이 아니면 없는 것으로 본다(resolveToday가 형식을 검증)
    today: z.string().optional().catch(undefined),
    // 데이터 읽기의 날짜 경계용. 어긋나면 없는 것으로 본다(서버가 한국 시간으로 둔다)
    utcOffsetMinutes: z.number().int().min(-840).max(840).optional().catch(undefined),
  })
  .refine(
    (data) =>
      data.message.trim().length > 0 ||
      (data.images?.length ?? 0) > 0 ||
      (data.pdfs?.length ?? 0) > 0,
    { message: '메시지나 첨부 중 하나는 있어야 합니다' }
  )
  .refine(
    (data) =>
      (data.pdfs ?? []).reduce((sum, pdf) => sum + pdf.pages.length, 0) <=
      MAX_PDF_PAGES_PER_REQUEST,
    { message: `PDF는 한 번에 총 ${MAX_PDF_PAGES_PER_REQUEST}페이지까지 분석할 수 있어요` }
  );

export type AssistantRequestData = z.infer<typeof assistantRequestSchema>;

// 규약(protocol.ts)의 요청 타입과 어긋나면 컴파일 에러가 나게 한다
type _AssertRequestInSync =
  AssistantRequest extends z.input<typeof assistantRequestSchema> ? true : never;
const _assertRequestInSync: _AssertRequestInSync = true;
void _assertRequestInSync;

export function hasAttachments(input: AssistantRequestData): boolean {
  return (input.images?.length ?? 0) > 0 || (input.pdfs?.length ?? 0) > 0;
}
