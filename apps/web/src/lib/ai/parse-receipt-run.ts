import { zodTextFormat } from 'openai/helpers/zod';
import type { Locale } from '@/lib/locale';
import { getCoupleCurrencyAdmin } from './couple-currency';
import { getOpenAIClient } from './openai';
import { PARSE_MODEL } from './parse-entries-core';
import {
  buildMockReceiptResponse,
  buildReceiptSystemPrompt,
  categoriesForType,
  fromReceiptOutput,
  receiptOutputSchema,
  type ParseReceiptInput,
  type ParseReceiptOutput,
} from './parse-receipt-core';

/**
 * 영수증 사진 1장에서 품목을 읽는다(서버 전용) — docs/pages/inner/cashbook-split.md 「2단계」.
 * 호출 방식은 parse-entries와 같다: Responses API + Structured Outputs, 원본 해상도, 저장하지 않음.
 */
export async function runParseReceipt(
  context: { coupleId: string; locale: Locale },
  input: ParseReceiptInput
): Promise<ParseReceiptOutput> {
  const categories = categoriesForType(input.categories, input.type);

  if (process.env.USE_AI_MOCK === 'true') {
    return buildMockReceiptResponse(categories, input.description);
  }

  const currency = await getCoupleCurrencyAdmin(context.coupleId);
  const response = await getOpenAIClient().responses.parse({
    model: PARSE_MODEL,
    store: false,
    max_output_tokens: 16000,
    reasoning: { effort: 'low' },
    instructions: buildReceiptSystemPrompt({
      categories,
      type: input.type,
      description: input.description,
      currency,
      locale: context.locale,
    }),
    input: [
      {
        role: 'user',
        content: [{ type: 'input_image', image_url: input.image, detail: 'original' }],
      },
    ],
    text: { format: zodTextFormat(receiptOutputSchema, 'parse_receipt') },
  });

  if (!response.output_parsed) {
    console.error('[parse-receipt] 빈 응답', {
      status: response.status,
      incomplete: response.incomplete_details,
    });
    throw new Error(`빈 응답 (status=${response.status})`);
  }
  return fromReceiptOutput(response.output_parsed, categories, currency);
}
