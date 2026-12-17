import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ParseCategory } from '@/lib/ai/parse-entries-core';
import {
  MockReceiptFailure,
  buildMockReceiptResponse,
  buildReceiptSystemPrompt,
  categoriesForType,
  fromReceiptOutput,
  parseReceiptInputSchema,
} from '@/lib/ai/parse-receipt-core';

const CATEGORIES: ParseCategory[] = [
  { name: '식비', group: 'expense' },
  { name: '소모품', group: 'expense', description: '휴지·세제 같은 생활용품' },
  { name: '월급', group: 'income' },
];
const IMAGE = 'data:image/png;base64,AAAA';

describe('parseReceiptInputSchema', () => {
  it('이미지·구분·카테고리를 받는다', () => {
    const parsed = parseReceiptInputSchema.safeParse({
      images: [IMAGE],
      type: 'expense',
      categories: CATEGORIES,
      description: '코스트코',
    });
    assert.ok(parsed.success);
    assert.equal(parsed.data.description, '코스트코');
  });

  it('이미지가 아니면 거절한다', () => {
    const parsed = parseReceiptInputSchema.safeParse({
      images: ['data:application/pdf;base64,AAAA'],
      type: 'expense',
      categories: CATEGORIES,
    });
    assert.equal(parsed.success, false);
  });

  it('너무 긴 메모는 없는 것으로 본다', () => {
    const parsed = parseReceiptInputSchema.safeParse({
      images: [IMAGE],
      type: 'expense',
      categories: CATEGORIES,
      description: 'a'.repeat(201),
    });
    assert.ok(parsed.success);
    assert.equal(parsed.data.description, undefined);
  });
});

describe('parseReceiptInputSchema — 사진 수', () => {
  const base = { type: 'expense', categories: CATEGORIES };

  it('같은 결제를 나눠 찍은 사진을 10장까지 받는다', () => {
    const parsed = parseReceiptInputSchema.safeParse({ ...base, images: Array(10).fill(IMAGE) });
    assert.ok(parsed.success);
    assert.equal(parsed.data.images.length, 10);
  });

  it('사진이 없거나 10장을 넘으면 거절한다', () => {
    assert.equal(parseReceiptInputSchema.safeParse({ ...base, images: [] }).success, false);
    assert.equal(
      parseReceiptInputSchema.safeParse({ ...base, images: Array(11).fill(IMAGE) }).success,
      false
    );
  });

  it('여러 장 중 하나라도 이미지가 아니면 거절한다', () => {
    const parsed = parseReceiptInputSchema.safeParse({
      ...base,
      images: [IMAGE, 'data:application/pdf;base64,AAAA'],
    });
    assert.equal(parsed.success, false);
  });
});

describe('buildReceiptSystemPrompt — 여러 장', () => {
  const options = {
    categories: CATEGORIES,
    type: 'expense' as const,
    currency: 'KRW' as const,
    locale: 'ko' as const,
  };

  it('한 장이면 겹친 품목 규칙을 넣지 않는다', () => {
    assert.ok(!buildReceiptSystemPrompt(options).includes('같은 결제 한 건'));
  });

  it('여러 장이면 같은 결제로 읽고 겹친 품목을 한 번만 세게 한다', () => {
    const prompt = buildReceiptSystemPrompt({ ...options, imageCount: 3 });
    assert.ok(prompt.includes('이미지 3장'));
    assert.ok(prompt.includes('한 번만'));
  });
});

describe('categoriesForType', () => {
  it('내역의 구분에 맞는 카테고리만 남긴다', () => {
    assert.deepEqual(
      categoriesForType(CATEGORIES, 'expense').map((c) => c.name),
      ['식비', '소모품']
    );
  });

  it('구분을 모르는 카테고리는 남긴다', () => {
    assert.equal(categoriesForType([{ name: '기타' }], 'income').length, 1);
  });
});

describe('fromReceiptOutput', () => {
  const expense = categoriesForType(CATEGORIES, 'expense');

  it('금액을 정수로 바꾸고 0 이하 품목은 버린다', () => {
    const result = fromReceiptOutput(
      {
        items: [
          { name: '우유', amount: 5980, category: '식비' },
          { name: '할인', amount: -1000, category: '식비' },
          { name: '봉투', amount: 0, category: '소모품' },
        ],
        receiptTotal: 4980,
        currency: '',
      },
      expense,
      'KRW'
    );
    assert.deepEqual(result, {
      items: [{ name: '우유', amount: 5980, category: '식비' }],
      receiptTotal: 4980,
    });
  });

  it('바코드처럼 터무니없이 큰 숫자는 금액으로 받지 않는다', () => {
    const result = fromReceiptOutput(
      {
        items: [
          { name: '우유', amount: 5980, category: '식비' },
          { name: '바코드', amount: 8.8e21, category: '식비' },
        ],
        receiptTotal: 1e30,
        currency: '',
      },
      expense,
      'KRW'
    );
    assert.deepEqual(result, {
      items: [{ name: '우유', amount: 5980, category: '식비' }],
      receiptTotal: null,
    });
  });

  it('소수 통화는 최소 단위로 바꾼다', () => {
    const result = fromReceiptOutput(
      {
        items: [{ name: 'Milk', amount: 12.5, category: '식비' }],
        receiptTotal: 12.5,
        currency: 'USD',
      },
      expense,
      'USD'
    );
    assert.equal(result.items[0].amount, 1250);
    assert.equal(result.receiptTotal, 1250);
  });

  it('표기만 다른 카테고리는 목록 이름으로 맞춘다', () => {
    const result = fromReceiptOutput(
      {
        items: [{ name: '세제', amount: 9000, category: ' 소모품 ' }],
        receiptTotal: null,
        currency: '',
      },
      expense,
      'KRW'
    );
    assert.equal(result.items[0].category, '소모품');
  });

  it('목록에 없거나 구분이 다른 카테고리는 빈 문자열로 둔다', () => {
    const result = fromReceiptOutput(
      {
        items: [
          { name: '화분', amount: 12000, category: '인테리어' },
          { name: '상품권', amount: 50000, category: '월급' },
        ],
        receiptTotal: null,
        currency: '',
      },
      expense,
      'KRW'
    );
    assert.deepEqual(
      result.items.map((i) => i.category),
      ['', '']
    );
  });

  it('이름을 다듬고 빈 이름은 버린다', () => {
    const result = fromReceiptOutput(
      {
        items: [
          { name: `  "커클랜드"\n키친타월 ${'가'.repeat(60)}`, amount: 26000, category: '소모품' },
          { name: '   ', amount: 1000, category: '식비' },
        ],
        receiptTotal: 0,
        currency: '',
      },
      expense,
      'KRW'
    );
    assert.equal(result.items.length, 1);
    assert.ok(result.items[0].name.startsWith('커클랜드 키친타월'));
    assert.ok(result.items[0].name.length <= 40);
    assert.equal(result.receiptTotal, null);
  });

  it('가계부 통화가 아닌 영수증은 환산하지 않고 1/100 단위와 통화를 돌려준다', () => {
    const result = fromReceiptOutput(
      {
        items: [
          { name: 'Vitamin D3', amount: 6.62, category: '식비' },
          { name: 'Lip Balm', amount: 3.32, category: '소모품' },
        ],
        receiptTotal: 63.94,
        currency: 'usd',
      },
      expense,
      'KRW'
    );
    assert.deepEqual(
      result.items.map((item) => item.amount),
      [662, 332]
    );
    assert.equal(result.receiptTotal, 6394);
    assert.equal(result.foreignCurrency, 'USD');
  });

  it('가계부 통화와 같거나 통화를 모르면 외화로 보지 않는다', () => {
    const output = {
      items: [{ name: '우유', amount: 5980, category: '식비' }],
      receiptTotal: 5980,
    };
    assert.equal(
      fromReceiptOutput({ ...output, currency: 'KRW' }, expense, 'KRW').foreignCurrency,
      undefined
    );
    assert.equal(
      fromReceiptOutput({ ...output, currency: '' }, expense, 'KRW').foreignCurrency,
      undefined
    );
  });
});

describe('buildReceiptSystemPrompt', () => {
  it('내역 구분의 카테고리와 메모를 담는다', () => {
    const prompt = buildReceiptSystemPrompt({
      categories: CATEGORIES,
      type: 'expense',
      description: '코스트코',
      currency: 'KRW',
      locale: 'ko',
    });
    assert.ok(prompt.includes('소모품'));
    assert.ok(prompt.includes('휴지·세제 같은 생활용품'));
    assert.ok(prompt.includes('코스트코'));
    assert.ok(!prompt.includes('월급'));
  });
});

describe('buildMockReceiptResponse', () => {
  it('품목 5개(합계 140,000)를 식비·소모품으로 나눈다', () => {
    const result = buildMockReceiptResponse(CATEGORIES, '코스트코');
    assert.equal(result.items.length, 5);
    assert.equal(
      result.items.reduce((sum, i) => sum + i.amount, 0),
      140000
    );
    assert.equal(
      result.items.filter((i) => i.category === '소모품').reduce((sum, i) => sum + i.amount, 0),
      48000
    );
    assert.equal(result.receiptTotal, 140000);
  });

  it('소모품이 없으면 소비에, 둘 다 없으면 분류하지 않는다', () => {
    const withSobi = buildMockReceiptResponse([{ name: '식비' }, { name: '소비' }], undefined);
    assert.equal(withSobi.items[4].category, '소비');
    const none = buildMockReceiptResponse([{ name: '식비' }], undefined);
    assert.equal(none.items[4].category, '');
  });

  it('내역없음이면 빈 품목, 전체실패면 던진다', () => {
    assert.deepEqual(buildMockReceiptResponse(CATEGORIES, '코스트코 내역없음'), {
      items: [],
      receiptTotal: null,
    });
    assert.throws(() => buildMockReceiptResponse(CATEGORIES, '전체실패'), MockReceiptFailure);
  });
});
