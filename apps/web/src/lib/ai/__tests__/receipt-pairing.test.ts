import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ParsedEntry } from '@/lib/ai/parse-entries-core';
import {
  applyMockReceiptPairing,
  applyReceiptPairs,
  findReceiptPairs,
  type AttachmentResult,
} from '@/lib/ai/receipt-pairing';

const entry = (overrides: Partial<ParsedEntry>): ParsedEntry => ({
  type: 'expense',
  amount: 140000,
  category: '식비',
  description: '코스트코',
  date: '2026-12-14',
  confidence: 0.9,
  ...overrides,
});

/** 카드 내역 1장(순번 0) + 영수증 1장(순번 1) */
const statement = (entries: Partial<ParsedEntry>[]): AttachmentResult => ({
  sourceKind: 'card',
  entries: entries.map((e) => entry({ sourceIndex: 0, ...e })),
});
const receipt = (overrides: Partial<ParsedEntry> = {}, sourceIndex = 1): AttachmentResult => ({
  sourceKind: 'unknown',
  entries: [entry({ sourceIndex, description: '코스트코 양재점', ...overrides })],
});

const ITEMS = {
  items: [
    { name: '불고기', amount: 92000, category: '식비' },
    { name: '세제', amount: 48000, category: '소모품' },
  ],
  receiptTotal: 140000,
};

describe('findReceiptPairs', () => {
  it('영수증과 구분·금액·날짜가 같은 카드 내역을 짝짓는다', () => {
    const results = [statement([{ amount: 9000, description: '김밥' }, {}]), receipt()];
    assert.deepEqual(findReceiptPairs(results, { imageCount: 2 }), [
      {
        receiptResult: 1,
        extraResults: [],
        imageIndexes: [1],
        statementResult: 0,
        statementEntry: 1,
      },
    ]);
  });

  it('날짜가 하루 차이면 짝짓고 이틀 차이면 짝짓지 않는다', () => {
    const near = [statement([{ date: '2026-12-15' }]), receipt()];
    assert.equal(findReceiptPairs(near, { imageCount: 2 }).length, 1);
    const far = [statement([{ date: '2026-12-16' }]), receipt()];
    assert.equal(findReceiptPairs(far, { imageCount: 2 }).length, 0);
  });

  it('같은 날짜의 내역을 하루 차이 내역보다 먼저 고른다', () => {
    const results = [statement([{ date: '2026-12-13' }, { date: '2026-12-14' }]), receipt()];
    assert.equal(findReceiptPairs(results, { imageCount: 2 })[0].statementEntry, 1);
  });

  it('금액이나 구분이 다르면 짝짓지 않는다', () => {
    assert.equal(
      findReceiptPairs([statement([{ amount: 139000 }]), receipt()], { imageCount: 2 }).length,
      0
    );
    assert.equal(
      findReceiptPairs([statement([{ type: 'income' }]), receipt()], { imageCount: 2 }).length,
      0
    );
  });

  it('송금·카드대금 표시가 붙은 내역은 짝이 아니다', () => {
    const results = [statement([{ isTransfer: true }, { isCardPayment: true }]), receipt()];
    assert.equal(findReceiptPairs(results, { imageCount: 2 }).length, 0);
  });

  it('내역이 2건 이상 나온 첨부나 카드 내역으로 판별된 첨부는 영수증이 아니다', () => {
    const twoEntries: AttachmentResult = {
      sourceKind: 'unknown',
      entries: [entry({ sourceIndex: 1 }), entry({ sourceIndex: 1, amount: 5000 })],
    };
    assert.equal(findReceiptPairs([statement([{}]), twoEntries], { imageCount: 2 }).length, 0);
    const twoStatements = [statement([{}]), { ...receipt(), sourceKind: 'card' as const }];
    assert.equal(findReceiptPairs(twoStatements, { imageCount: 2 }).length, 0);
  });

  it('PDF 쪽에서 나온 내역은 영수증 후보가 아니다', () => {
    // 이미지 1장 뒤의 순번 1은 PDF 쪽이다
    assert.equal(findReceiptPairs([statement([{}]), receipt()], { imageCount: 1 }).length, 0);
  });

  it('영수증끼리는 짝짓지 않는다', () => {
    const results = [receipt({}, 0), receipt({}, 1)];
    assert.equal(findReceiptPairs(results, { imageCount: 2 }).length, 0);
  });

  it('내역 1건은 영수증 1장하고만 짝짓는다', () => {
    const results = [statement([{}]), receipt({}, 1), receipt({}, 2)];
    assert.equal(findReceiptPairs(results, { imageCount: 3 }).length, 1);
    const two = [statement([{}, {}]), receipt({}, 1), receipt({}, 2)];
    assert.deepEqual(
      findReceiptPairs(two, { imageCount: 3 }).map((p) => p.statementEntry),
      [0, 1]
    );
  });

  it('사용자가 종류를 골랐으면 판별이 unknown이어도 여러 건 나온 첨부는 내역으로 본다', () => {
    const picked: AttachmentResult = {
      sourceKind: 'unknown',
      entries: [entry({ sourceIndex: 0 }), entry({ sourceIndex: 0, amount: 5000 })],
    };
    assert.equal(findReceiptPairs([picked, receipt()], { imageCount: 2 }).length, 0);
    assert.equal(
      findReceiptPairs([picked, receipt()], { imageCount: 2, imageKind: 'card' }).length,
      1
    );
  });

  it('한 요청에서 상한까지만 짝짓는다', () => {
    const results = [statement([{}, {}, {}]), receipt({}, 1), receipt({}, 2), receipt({}, 3)];
    assert.equal(findReceiptPairs(results, { imageCount: 4, maxPairs: 2 }).length, 2);
  });
});

describe('findReceiptPairs — 여러 장짜리 영수증', () => {
  /** 영수증의 나머지 장: 합계가 안 보여 내역이 없거나, 보이는 품목만 더한 작은 금액 1건 */
  const page = (sourceIndex: number, overrides?: Partial<ParsedEntry>): AttachmentResult => ({
    sourceKind: 'unknown',
    attachmentIndex: sourceIndex,
    entries: overrides ? [entry({ sourceIndex, ...overrides })] : [],
  });

  it('이어 올린 장들을 금액이 맞은 장과 같은 영수증으로 묶는다', () => {
    const results = [statement([{}]), page(1, { amount: 52000 }), receipt({}, 2), page(3)];
    const [pair] = findReceiptPairs(results, { imageCount: 4 });
    assert.equal(pair.receiptResult, 2);
    assert.deepEqual(pair.extraResults, [1, 3]);
    assert.deepEqual(pair.imageIndexes, [1, 2, 3]);
  });

  it('장마다 같은 합계가 찍혀 있어도 한 영수증으로 묶는다', () => {
    const results = [statement([{}]), receipt({}, 1), receipt({}, 2)];
    const pairs = findReceiptPairs(results, { imageCount: 3 });
    assert.equal(pairs.length, 1);
    assert.deepEqual(pairs[0].imageIndexes, [1, 2]);
  });

  it('금액이 맞은 장이 둘 이상인 묶음은 나머지 장을 붙이지 않는다', () => {
    const results = [
      statement([{}, { amount: 30000 }]),
      receipt({}, 1),
      page(2, { amount: 12000 }),
      receipt({ amount: 30000 }, 3),
    ];
    const pairs = findReceiptPairs(results, { imageCount: 4 });
    assert.equal(pairs.length, 2);
    assert.ok(pairs.every((p) => p.extraResults.length === 0));
  });

  it('기준 장보다 금액이 크거나 구분이 다른 장, 내역이 여러 건인 장은 붙이지 않는다', () => {
    const bigger = [statement([{}]), receipt({}, 1), page(2, { amount: 200000 })];
    assert.deepEqual(findReceiptPairs(bigger, { imageCount: 3 })[0].extraResults, []);
    const income = [statement([{}]), receipt({}, 1), page(2, { type: 'income', amount: 100 })];
    assert.deepEqual(findReceiptPairs(income, { imageCount: 3 })[0].extraResults, []);
    const memo: AttachmentResult = {
      sourceKind: 'unknown',
      attachmentIndex: 2,
      entries: [entry({ sourceIndex: 2, amount: 100 }), entry({ sourceIndex: 2, amount: 200 })],
    };
    assert.deepEqual(
      findReceiptPairs([statement([{}]), receipt({}, 1), memo], { imageCount: 3 })[0].extraResults,
      []
    );
  });

  it('카드 내역 이미지를 사이에 두고 떨어진 장은 붙이지 않는다', () => {
    const second: AttachmentResult = {
      sourceKind: 'card',
      entries: [entry({ sourceIndex: 2, amount: 5000 })],
    };
    const results = [statement([{}]), receipt({}, 1), second, page(3)];
    assert.deepEqual(findReceiptPairs(results, { imageCount: 4 })[0].extraResults, []);
  });

  it('한 영수증은 5장까지만 묶는다', () => {
    const results = [statement([{}]), receipt({}, 1), ...[2, 3, 4, 5, 6, 7].map((i) => page(i))];
    assert.equal(findReceiptPairs(results, { imageCount: 8 })[0].imageIndexes.length, 5);
  });

  it('나머지 장에서 나온 내역도 함께 뺀다', () => {
    const results = [statement([{}]), receipt({}, 1), page(2, { amount: 52000 })];
    const pairs = findReceiptPairs(results, { imageCount: 3 });
    const next = applyReceiptPairs(results, pairs, [ITEMS]);
    assert.equal(next[1].entries.length, 0);
    assert.equal(next[2].entries.length, 0);
    assert.ok(next[0].entries[0].receipt);
  });
});

describe('applyMockReceiptPairing — 여러장', () => {
  it("'여러장'이 있으면 첫 첨부 뒤의 첨부를 모두 뺀다", () => {
    const entries = [0, 1, 2, 3].map((sourceIndex) => entry({ sourceIndex }));
    const next = applyMockReceiptPairing([entry({}), ...entries], {
      text: '영수증첨부 여러장',
      attachmentsCount: 4,
      categories: [{ name: '식비', group: 'expense' }],
      today: '2026-12-14',
    });
    assert.deepEqual(
      next.map((e) => e.sourceIndex),
      [undefined, 0]
    );
  });
});

describe('applyReceiptPairs', () => {
  const results = [statement([{ amount: 9000 }, {}]), receipt()];
  const pairs = findReceiptPairs(results, { imageCount: 2 });

  it('품목을 카드 내역에 붙이고 영수증에서 나온 내역을 뺀다', () => {
    const next = applyReceiptPairs(results, pairs, [ITEMS]);
    assert.deepEqual(next[0].entries[1].receipt, ITEMS);
    assert.equal(next[0].entries[0].receipt, undefined);
    assert.deepEqual(next[1].entries, []);
  });

  it('품목을 읽지 못한 짝은 그대로 둔다', () => {
    for (const read of [null, { items: [], receiptTotal: null }]) {
      const next = applyReceiptPairs(results, pairs, [read]);
      assert.equal(next[0].entries[1].receipt, undefined);
      assert.equal(next[1].entries.length, 1);
    }
  });

  it('원본을 바꾸지 않는다', () => {
    applyReceiptPairs(results, pairs, [ITEMS]);
    assert.equal(results[0].entries[1].receipt, undefined);
    assert.equal(results[1].entries.length, 1);
  });
});

describe('applyMockReceiptPairing', () => {
  const entries = [
    entry({ description: '글', amount: 9000 }),
    entry({ sourceIndex: 0, amount: 15000 }),
    entry({ sourceIndex: 1, amount: 4500 }),
  ];
  const options = {
    attachmentsCount: 2,
    categories: [{ name: '식비' }, { name: '소비' }],
    today: '2026-12-14',
  };

  it('신호가 있으면 첫 첨부를 코스트코 내역으로 바꾸고 마지막 첨부의 내역을 뺀다', () => {
    const next = applyMockReceiptPairing(entries, { ...options, text: '영수증첨부' });
    assert.equal(next.length, 2);
    assert.equal(next[1].amount, 140000);
    assert.equal(next[1].receipt?.items.length, 5);
    assert.equal(next[1].receipt?.items[4].category, '소비');
  });

  it('신호가 없거나 첨부가 1개면 그대로 둔다', () => {
    assert.equal(applyMockReceiptPairing(entries, { ...options, text: '카드' }), entries);
    assert.equal(
      applyMockReceiptPairing(entries, { ...options, text: '영수증첨부', attachmentsCount: 1 }),
      entries
    );
  });
});
