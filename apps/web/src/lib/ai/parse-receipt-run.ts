import type { CurrencyCode } from '@uandi/cashbook-core';
import type OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import type { Locale } from '@/lib/locale';
import { getCoupleCurrencyAdmin } from './couple-currency';
import { getOpenAIClient } from './openai';
import { PARSE_MODEL, type ParseCategory } from './parse-entries-core';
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
 * 영수증 사진(같은 결제를 나눠 찍은 1~5장)에서 품목을 읽는다(서버 전용) — docs/pages/inner/cashbook-split.md 「2단계」.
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
  return readReceiptWithModel({
    client: getOpenAIClient(),
    currency,
    categories,
    type: input.type,
    images: input.images,
    description: input.description,
    locale: context.locale,
  });
}

/**
 * 영수증 품목 읽기 모델 1회 호출. `categories`는 이미 내역의 구분에 맞게 추린 목록이어야 한다.
 * parse-receipt 라우트와, 카드 내역과 영수증을 함께 올렸을 때의 짝짓기(runParseEntries)가 함께 쓴다.
 */
export async function readReceiptWithModel(options: {
  client: OpenAI;
  currency: CurrencyCode;
  categories: ParseCategory[];
  type: 'income' | 'expense';
  /** 같은 결제 한 건을 찍은 사진들 */
  images: string[];
  description?: string;
  locale: Locale;
}): Promise<ParseReceiptOutput> {
  const { client, currency, categories, type, images, description, locale } = options;
  const response = await client.responses.parse({
    model: PARSE_MODEL,
    store: false,
    max_output_tokens: 16000,
    reasoning: { effort: 'low' },
    instructions: buildReceiptSystemPrompt({
      categories,
      type,
      description,
      currency,
      locale,
      imageCount: images.length,
    }),
    input: [
      {
        role: 'user',
        content: images.map((image) => ({
          type: 'input_image' as const,
          image_url: image,
          detail: 'original' as const,
        })),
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
