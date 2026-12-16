import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assignReceipt,
  receiptForEntry,
  applySplitChange,
  expandSplitEntry,
  savedEntryCount,
  splitCategoryNames,
  applyReceiptToEntry,
  keptAfterEdit,
  splitProposalFromReceipt,
  withSplitProposal,
  draftFromReceiptItems,
  moveSplitItem,
  reassignSplitItems,
  splitRemainder,
  toSplitParts,
} from '@/utils/split-entry';

describe('splitRemainder', () => {
  it('추가 줄에 적은 금액을 뺀 나머지를 돌려준다', () => {
    assert.equal(splitRemainder(140000, [{ category: '소모품', amount: 48000 }]), 92000);
  });

  it('비어 있는 줄은 0으로 본다', () => {
    assert.equal(splitRemainder(140000, [{ category: '' }]), 140000);
  });

  it('추가 줄 합계가 원래 금액을 넘으면 음수가 된다', () => {
    assert.equal(
      splitRemainder(10000, [
        { category: 'a', amount: 7000 },
        { category: 'b', amount: 5000 },
      ]),
      -2000
    );
  });
});

describe('toSplitParts', () => {
  it('남는 금액 줄을 첫 조각으로, 추가 줄을 그 뒤에 둔다', () => {
    assert.deepEqual(
      toSplitParts(140000, '식비', [
        { category: '소모품', amount: 48000 },
        { category: '여행', amount: 20000 },
      ]),
      [
        { category: '식비', amount: 72000 },
        { category: '소모품', amount: 48000 },
        { category: '여행', amount: 20000 },
      ]
    );
  });

  it('추가 줄이 없으면 저장할 수 없다', () => {
    assert.equal(toSplitParts(140000, '식비', []), null);
  });

  it('카테고리나 금액이 빈 줄이 있으면 저장할 수 없다', () => {
    assert.equal(toSplitParts(140000, '식비', [{ category: '', amount: 48000 }]), null);
    assert.equal(toSplitParts(140000, '식비', [{ category: '소모품' }]), null);
    assert.equal(toSplitParts(140000, '식비', [{ category: '소모품', amount: 0 }]), null);
  });

  it('남는 금액이 0 이하이면 저장할 수 없다', () => {
    assert.equal(toSplitParts(140000, '식비', [{ category: '소모품', amount: 140000 }]), null);
    assert.equal(toSplitParts(140000, '식비', [{ category: '소모품', amount: 150000 }]), null);
  });

  it('같은 카테고리가 두 번 나오면 저장할 수 없다', () => {
    assert.equal(toSplitParts(140000, '식비', [{ category: '식비', amount: 48000 }]), null);
    assert.equal(
      toSplitParts(140000, '식비', [
        { category: '소모품', amount: 48000 },
        { category: '소모품', amount: 1000 },
      ]),
      null
    );
  });
});

const RECEIPT = [
  { name: '불고기', amount: 38000, category: '식비' },
  { name: '키친타월', amount: 26000, category: '소모품' },
  { name: '연어', amount: 34000, category: '식비' },
  { name: '세제', amount: 22000, category: '소모품' },
  { name: '알 수 없음', amount: 5000, category: '' },
];

describe('draftFromReceiptItems', () => {
  it('원래 카테고리가 아닌 카테고리마다 줄을 만들고 품목 금액을 더한다', () => {
    const draft = draftFromReceiptItems(RECEIPT, '식비');
    assert.deepEqual(draft.rows, [{ category: '소모품', amount: 48000 }]);
    assert.equal(draft.items.length, 5);
  });

  it('원래 카테고리 품목과 분류하지 못한 품목은 남는 금액 줄에 둔다', () => {
    const draft = draftFromReceiptItems(RECEIPT, '식비');
    assert.deepEqual(
      draft.items.filter((i) => i.category === '').map((i) => i.name),
      ['불고기', '연어', '알 수 없음']
    );
  });

  it('줄은 영수증에 처음 나온 순서를 따른다', () => {
    const draft = draftFromReceiptItems(
      [
        { name: 'a', amount: 100, category: '여행' },
        { name: 'b', amount: 200, category: '소모품' },
        { name: 'c', amount: 300, category: '여행' },
      ],
      '식비'
    );
    assert.deepEqual(draft.rows, [
      { category: '여행', amount: 400 },
      { category: '소모품', amount: 200 },
    ]);
  });

  it('전부 원래 카테고리면 추가 줄이 없다', () => {
    assert.deepEqual(draftFromReceiptItems(RECEIPT.slice(0, 1), '식비').rows, []);
  });
});

describe('draftFromReceiptItems — 줄 올리기', () => {
  const ITEMS = [
    { name: '불고기', amount: 92000, category: '식비' },
    { name: '키친타월', amount: 48000, category: '소모품' },
  ];

  it('내역 카테고리와 겹치는 품목이 없고 금액이 다 차면 가장 큰 줄을 남는 금액 줄로 올린다', () => {
    const draft = draftFromReceiptItems(ITEMS, '장보기', 140000);
    assert.equal(draft.remainderCategory, '식비');
    assert.deepEqual(draft.rows, [{ category: '소모품', amount: 48000 }]);
    assert.deepEqual(
      draft.items.map((i) => i.category),
      ['', '소모품']
    );
  });

  it('영수증 전체 할인으로 품목 합이 결제 금액보다 커도 올린 줄이 차액을 받는다', () => {
    const draft = draftFromReceiptItems(ITEMS, '장보기', 130000);
    assert.equal(draft.remainderCategory, '식비');
    assert.deepEqual(toSplitParts(130000, draft.remainderCategory, draft.rows), [
      { category: '식비', amount: 82000 },
      { category: '소모품', amount: 48000 },
    ]);
  });

  it('남는 금액이 있으면 올리지 않는다', () => {
    const draft = draftFromReceiptItems(ITEMS, '장보기', 150000);
    assert.equal(draft.remainderCategory, '장보기');
    assert.equal(draft.rows.length, 2);
  });

  it('남는 금액 줄에 품목이 있으면 올리지 않는다(다른 영수증)', () => {
    const draft = draftFromReceiptItems(
      [...ITEMS, { name: '모름', amount: 1000, category: '' }],
      '장보기',
      140000
    );
    assert.equal(draft.remainderCategory, '장보기');
  });

  it('올려도 남는 금액이 0 이하면 그대로 둔다(다른 영수증)', () => {
    const draft = draftFromReceiptItems(ITEMS, '장보기', 40000);
    assert.equal(draft.remainderCategory, '장보기');
    assert.equal(draft.rows.length, 2);
  });

  it('withSplitProposal은 올린 줄의 카테고리를 내역 카테고리로 삼고 출처 표시를 뗀다', () => {
    const entry = withSplitProposal({
      amount: 140000,
      category: '장보기',
      categorySource: 'ai' as const,
      receipt: { items: ITEMS, receiptTotal: 140000 },
    });
    assert.equal(entry.category, '식비');
    assert.equal(entry.categorySource, undefined);
    assert.deepEqual(entry.split?.parts, [
      { category: '식비', amount: 92000 },
      { category: '소모품', amount: 48000 },
    ]);
  });
});

describe('moveSplitItem', () => {
  const draft = draftFromReceiptItems(RECEIPT, '식비');
  const idOf = (name: string) => draft.items.find((i) => i.name === name)!.id;

  it('남는 금액 줄의 품목을 있는 줄로 옮기면 그 줄 금액이 늘어난다', () => {
    const next = moveSplitItem(draft, idOf('연어'), '소모품', '식비');
    assert.deepEqual(next.rows, [{ category: '소모품', amount: 82000 }]);
    assert.equal(next.items.find((i) => i.name === '연어')!.category, '소모품');
  });

  it('줄이 없는 카테고리로 옮기면 새 줄이 생긴다', () => {
    const next = moveSplitItem(draft, idOf('연어'), '여행', '식비');
    assert.deepEqual(next.rows, [
      { category: '소모품', amount: 48000 },
      { category: '여행', amount: 34000 },
    ]);
  });

  it('남는 금액 줄로 옮기면 원래 줄에서 빼기만 한다', () => {
    const next = moveSplitItem(draft, idOf('세제'), '식비', '식비');
    assert.deepEqual(next.rows, [{ category: '소모품', amount: 26000 }]);
    assert.equal(next.items.find((i) => i.name === '세제')!.category, '');
  });

  it('품목이 모두 빠진 줄은 사라진다', () => {
    const once = moveSplitItem(draft, idOf('키친타월'), '여행', '식비');
    const twice = moveSplitItem(once, idOf('세제'), '여행', '식비');
    assert.deepEqual(twice.rows, [{ category: '여행', amount: 48000 }]);
  });

  it('금액을 손으로 줄여 둔 줄은 남은 품목의 합으로 맞춘다', () => {
    const edited = { ...draft, rows: [{ category: '소모품', amount: 10000 }] };
    const next = moveSplitItem(edited, idOf('키친타월'), '식비', '식비');
    assert.deepEqual(next.rows, [{ category: '소모품', amount: 22000 }]);
  });

  it('같은 자리로 옮기거나 없는 품목이면 그대로다', () => {
    assert.equal(moveSplitItem(draft, idOf('세제'), '소모품', '식비'), draft);
    assert.equal(moveSplitItem(draft, idOf('불고기'), '식비', '식비'), draft);
    assert.equal(moveSplitItem(draft, 'none', '여행', '식비'), draft);
  });

  it('원본을 바꾸지 않는다', () => {
    moveSplitItem(draft, idOf('연어'), '소모품', '식비');
    assert.deepEqual(draft.rows, [{ category: '소모품', amount: 48000 }]);
  });
});

describe('reassignSplitItems', () => {
  const { items } = draftFromReceiptItems(RECEIPT, '식비');

  it('줄의 카테고리가 바뀌면 그 줄의 품목이 따라간다', () => {
    const next = reassignSplitItems(items, '소모품', '여행');
    assert.deepEqual(
      next.filter((i) => i.category === '여행').map((i) => i.name),
      ['키친타월', '세제']
    );
  });

  it('줄을 지우면 품목은 남는 금액 줄로 돌아간다', () => {
    assert.ok(reassignSplitItems(items, '소모품', '').every((i) => i.category === ''));
  });

  it('카테고리가 없던 줄이면 남는 금액 줄의 품목을 건드리지 않는다', () => {
    assert.equal(reassignSplitItems(items, '', '여행'), items);
  });
});

describe('splitProposalFromReceipt', () => {
  const receipt = { items: RECEIPT.slice(0, 4), receiptTotal: 120000 };

  it('남는 금액 줄을 첫 조각으로 조각을 만든다', () => {
    const split = splitProposalFromReceipt({ amount: 120000, category: '식비' }, receipt);
    assert.deepEqual(split?.parts, [
      { category: '식비', amount: 72000 },
      { category: '소모품', amount: 48000 },
    ]);
    assert.equal(split?.items.length, 4);
    assert.equal(split?.receiptTotal, 120000);
  });

  it('내역 금액이 영수증보다 크면 차액은 첫 조각에 남는다', () => {
    const split = splitProposalFromReceipt({ amount: 130000, category: '식비' }, receipt);
    assert.equal(split?.parts[0].amount, 82000);
  });

  it('품목이 전부 내역의 카테고리면 나누지 않는다', () => {
    assert.equal(
      splitProposalFromReceipt(
        { amount: 120000, category: '소모품' },
        {
          items: RECEIPT.filter((i) => i.category === '소모품'),
          receiptTotal: 48000,
        }
      ),
      null
    );
  });

  it('다른 카테고리 품목의 합이 내역 금액 이상이면 나누지 않는다', () => {
    assert.equal(splitProposalFromReceipt({ amount: 48000, category: '식비' }, receipt), null);
  });
});

describe('withSplitProposal', () => {
  it('receipt를 split으로 바꾸고 receipt는 뗀다', () => {
    const next = withSplitProposal({
      amount: 120000,
      category: '식비',
      description: '코스트코',
      receipt: { items: RECEIPT.slice(0, 4), receiptTotal: 120000 },
    });
    assert.equal(next.split?.parts.length, 2);
    assert.equal('receipt' in next, false);
    assert.equal(next.description, '코스트코');
  });

  it('나눌 수 없는 영수증이면 보통 내역으로 둔다', () => {
    const next = withSplitProposal({
      amount: 1000,
      category: '식비',
      receipt: { items: RECEIPT, receiptTotal: null },
    });
    assert.equal('split' in next, false);
    assert.equal('receipt' in next, false);
  });

  it('receipt가 없으면 그대로다', () => {
    assert.deepEqual(withSplitProposal({ amount: 1000, category: '식비' }), {
      amount: 1000,
      category: '식비',
    });
  });
});

describe('expandSplitEntry', () => {
  const base = {
    type: 'expense' as const,
    amount: 120000,
    category: '식비',
    description: '코스트코',
    date: '2026-12-14',
    categorySource: 'ai' as const,
  };
  const split = splitProposalFromReceipt(base, {
    items: RECEIPT.slice(0, 4),
    receiptTotal: 120000,
  })!;

  it('나누지 않은 내역은 그대로 1건이다', () => {
    assert.deepEqual(expandSplitEntry(base), [base]);
    assert.equal(savedEntryCount({}), 1);
  });

  it('조각마다 1건이 되고 같은 묶음(원래 금액)을 가진다', () => {
    const drafts = expandSplitEntry({ ...base, split }, () => 'group-1');
    assert.deepEqual(
      drafts.map((d) => [d.category, d.amount]),
      [
        ['식비', 72000],
        ['소모품', 48000],
      ]
    );
    assert.ok(drafts.every((d) => d.splitGroup?.id === 'group-1' && d.splitGroup.total === 120000));
    assert.ok(drafts.every((d) => d.description === '코스트코' && d.date === '2026-12-14'));
    assert.equal(savedEntryCount({ split }), 2);
  });

  it('첫 조각만 카테고리 출처를 물려받는다', () => {
    const drafts = expandSplitEntry({ ...base, split }, () => 'g');
    assert.equal(drafts[0].categorySource, 'ai');
    assert.equal(drafts[1].categorySource, undefined);
  });

  it('카드 전용 값은 싣지 않는다', () => {
    const drafts = expandSplitEntry({ ...base, split, selected: true } as never, () => 'g');
    assert.equal('selected' in drafts[0], false);
    assert.equal('split' in drafts[0], false);
  });
});

describe('splitCategoryNames', () => {
  it('같은 구분만, 세부 구분 → 정렬 순서로, 이름은 한 번만', () => {
    const names = splitCategoryNames(
      [
        { name: '월급', group: 'income', subGroup: 'regular_income', sortOrder: 0 },
        { name: '여행', group: 'expense', subGroup: 'b', sortOrder: 0 },
        { name: '소모품', group: 'expense', subGroup: 'a', sortOrder: 2 },
        { name: '식비', group: 'expense', subGroup: 'a', sortOrder: 1 },
        { name: '식비', group: 'expense', subGroup: 'b', sortOrder: 5 },
      ],
      'expense',
      ['a', 'b']
    );
    assert.deepEqual(names, ['식비', '소모품', '여행']);
  });
});

describe('applySplitChange', () => {
  const split = splitProposalFromReceipt(
    { amount: 120000, category: '식비' },
    { items: RECEIPT.slice(0, 4), receiptTotal: 120000 }
  )!;
  const card = { amount: 120000, category: '식비', categorySource: 'ai' as const, split };

  it('null이면 나누기를 풀고 나머지는 그대로 둔다', () => {
    assert.deepEqual(applySplitChange(card, null), {
      amount: 120000,
      category: '식비',
      categorySource: 'ai',
    });
  });

  it('조각을 바꾼다', () => {
    const next = { ...split, parts: [{ category: '식비', amount: 100000 }, split.parts[1]] };
    assert.equal(applySplitChange(card, next).split, next);
    assert.equal(applySplitChange(card, next).categorySource, 'ai');
  });

  it('남는 금액 줄의 카테고리를 바꾸면 내역의 카테고리가 따라가고 출처를 뗀다', () => {
    const next = { ...split, parts: [{ category: '여행', amount: 72000 }, split.parts[1]] };
    const changed = applySplitChange(card, next);
    assert.equal(changed.category, '여행');
    assert.equal('categorySource' in changed, false);
  });

  it('원본을 바꾸지 않는다', () => {
    applySplitChange(card, null);
    assert.equal(card.split, split);
  });
});

describe('assignReceipt', () => {
  const receipt = {
    items: [
      { name: '불고기', amount: 92000, category: '식비' },
      { name: '세제', amount: 48000, category: '소모품' },
    ],
    receiptTotal: 140000,
  };
  const entry = (overrides: object = {}) => ({
    type: 'expense' as const,
    amount: 140000,
    category: '식비',
    ...overrides,
  });

  it('금액이 영수증 합계와 같은 지출이 한 건이면 그 내역에 붙인다', () => {
    const result = assignReceipt([entry({ amount: 9000 }), entry()], receipt);
    assert.equal(result.unassigned, null);
    assert.equal(result.entries[0].receipt, undefined);
    assert.deepEqual(result.entries[1].receipt, receipt);
  });

  it('금액이 같은 내역이 여럿이면 붙이지 않고 고르게 한다', () => {
    const result = assignReceipt([entry(), entry()], receipt);
    assert.deepEqual(result.unassigned, receipt);
    assert.ok(result.entries.every((e) => e.receipt === undefined));
  });

  it('금액이 같은 내역이 없으면 붙이지 않고 고르게 한다', () => {
    assert.deepEqual(assignReceipt([entry({ amount: 138000 })], receipt).unassigned, receipt);
  });

  it('수입·송금·카드대금 내역은 후보가 아니다', () => {
    const entries = [
      entry({ type: 'income' }),
      entry({ isTransfer: true }),
      entry({ isCardPayment: true }),
    ];
    assert.deepEqual(assignReceipt(entries, receipt).unassigned, receipt);
    assert.equal(assignReceipt([...entries, entry()], receipt).unassigned, null);
  });

  it('합계를 읽지 못한 영수증은 고르게 한다', () => {
    const noTotal = { ...receipt, receiptTotal: null };
    assert.deepEqual(assignReceipt([entry()], noTotal).unassigned, noTotal);
  });

  it('영수증이 없거나 품목이 없으면 그대로 둔다', () => {
    const entries = [entry()];
    assert.deepEqual(assignReceipt(entries, undefined), { entries, unassigned: null });
    assert.equal(assignReceipt(entries, { items: [], receiptTotal: 140000 }).unassigned, null);
  });
});

describe('receiptForEntry — 외화 영수증', () => {
  const usd = {
    items: [
      { name: 'Vitamin D3', amount: 2000, category: '식비' },
      { name: 'CoQ10', amount: 1500, category: '식비' },
      { name: 'Gummies', amount: 500, category: '식비' },
      { name: 'Lip Balm', amount: 600, category: '소비' },
      { name: 'Serum', amount: 400, category: '소비' },
    ],
    receiptTotal: 5000,
    foreignCurrency: 'USD',
  };

  it('가계부 통화의 영수증은 그대로 둔다', () => {
    const receipt = {
      items: [{ name: '우유', amount: 5980, category: '식비' }],
      receiptTotal: 5980,
    };
    assert.deepEqual(receiptForEntry(receipt, 70000), receipt);
  });

  it('품목 금액을 내역 금액에 비례해 환산하고 합계를 내역 금액으로 맞춘다', () => {
    const result = receiptForEntry(usd, 70000);
    assert.deepEqual(
      result.items.map((item) => item.amount),
      [28000, 21000, 7000, 8400, 5600]
    );
    assert.equal(result.receiptTotal, 70000);
    assert.equal(result.convertedFrom, 'USD');
    assert.equal('foreignCurrency' in result, false);
  });

  it('나누어떨어지지 않아도 품목 합이 내역 금액과 같다', () => {
    const result = receiptForEntry(
      {
        items: [
          { name: 'a', amount: 694, category: '식비' },
          { name: 'b', amount: 662, category: '식비' },
          { name: 'c', amount: 332, category: '소비' },
        ],
        receiptTotal: 1688,
        foreignCurrency: 'USD',
      },
      86536
    );
    assert.equal(
      result.items.reduce((sum, item) => sum + item.amount, 0),
      86536
    );
    assert.ok(result.items.every((item) => Number.isInteger(item.amount) && item.amount > 0));
  });

  it('합계가 품목 합보다 크면 차액은 남는 금액으로 간다', () => {
    const result = receiptForEntry({ ...usd, receiptTotal: 10000 }, 70000);
    assert.equal(
      result.items.reduce((sum, item) => sum + item.amount, 0),
      35000
    );
  });

  it('전체 할인으로 품목 합이 합계보다 크면 품목 합을 기준으로 환산한다', () => {
    const result = receiptForEntry({ ...usd, receiptTotal: 4000 }, 70000);
    assert.equal(
      result.items.reduce((sum, item) => sum + item.amount, 0),
      70000
    );
  });

  it('외화 영수증은 금액이 우연히 같아도 자동으로 붙이지 않는다', () => {
    const entries = [{ type: 'expense' as const, amount: 5000, category: '식비' }];
    const result = assignReceipt(entries, usd);
    assert.equal(result.unassigned, usd);
  });

  it('withSplitProposal은 외화 영수증을 환산해 조각을 만든다', () => {
    const result = withSplitProposal({ amount: 70000, category: '식비', receipt: usd });
    assert.deepEqual(result.split?.parts, [
      { category: '식비', amount: 56000 },
      { category: '소비', amount: 14000 },
    ]);
    assert.equal(result.split?.convertedFrom, 'USD');
  });
});

describe('applyReceiptToEntry', () => {
  const receipt = {
    items: [
      { name: '소고기', amount: 92000, category: '식비' },
      { name: '휴지', amount: 48000, category: '소비' },
    ],
    receiptTotal: 140000,
  };

  it('나눌 수 있으면 조각을 붙여 돌려준다', () => {
    const next = applyReceiptToEntry({ amount: 140000, category: '식비' }, receipt);
    assert.deepEqual(next?.split?.parts, [
      { category: '식비', amount: 92000 },
      { category: '소비', amount: 48000 },
    ]);
  });

  it('그 영수증으로 나눌 수 없으면 null', () => {
    assert.equal(applyReceiptToEntry({ amount: 48000, category: '식비' }, receipt), null);
  });
});

describe('keptAfterEdit', () => {
  const split = { parts: [], items: [], receiptTotal: null };
  const prev = { amount: 1000, category: '식비', categorySource: 'ai' as const, split };

  it('금액·카테고리가 그대로면 출처와 나누기를 남긴다', () => {
    assert.deepEqual(keptAfterEdit(prev, { amount: 1000, category: '식비' }), {
      categorySource: 'ai',
      split,
    });
  });

  it('금액만 바꾸면 나누기만 푼다', () => {
    assert.deepEqual(keptAfterEdit(prev, { amount: 2000, category: '식비' }), {
      categorySource: 'ai',
    });
  });

  it('카테고리를 바꾸면 둘 다 뗀다', () => {
    assert.deepEqual(keptAfterEdit(prev, { amount: 1000, category: '소비' }), {});
  });
});
