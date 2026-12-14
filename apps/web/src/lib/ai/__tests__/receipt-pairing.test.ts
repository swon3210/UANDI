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
      { receiptResult: 1, imageIndex: 1, statementResult: 0, statementEntry: 1 },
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
