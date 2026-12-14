import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { splitRemainder, toSplitParts } from '@/utils/split-entry';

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
