import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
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
