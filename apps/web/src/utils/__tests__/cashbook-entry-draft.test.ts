import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { duplicateScopeRange } from '@/utils/cashbook-duplicate';
import { entryDraftSchema, toNewEntry } from '@/utils/cashbook-entry-draft';

const valid = {
  type: 'expense',
  amount: 9000,
  category: '식비',
  description: '김치찌개',
  date: '2026-11-30',
};

describe('entryDraftSchema', () => {
  it('정상 초안은 통과하고 앞뒤 공백을 정리한다', () => {
    const parsed = entryDraftSchema.parse({ ...valid, category: ' 식비 ', description: ' 점심 ' });
    assert.equal(parsed.category, '식비');
    assert.equal(parsed.description, '점심');
  });

  it('금액은 양의 정수만', () => {
    for (const amount of [0, -100, 1.5, Number.NaN, '9000']) {
      assert.equal(entryDraftSchema.safeParse({ ...valid, amount }).success, false);
    }
  });

  it('구분·카테고리·날짜 형식이 틀리면 거절한다', () => {
    assert.equal(entryDraftSchema.safeParse({ ...valid, type: 'transfer' }).success, false);
    assert.equal(entryDraftSchema.safeParse({ ...valid, category: '  ' }).success, false);
    assert.equal(entryDraftSchema.safeParse({ ...valid, date: '2026/11/30' }).success, false);
    assert.equal(entryDraftSchema.safeParse({ ...valid, date: '어제' }).success, false);
  });

  it('스키마에 없는 키는 버린다', () => {
    const parsed = entryDraftSchema.parse({ ...valid, coupleId: 'other', isAdmin: true });
    assert.deepEqual(Object.keys(parsed).sort(), [
      'amount',
      'category',
      'date',
      'description',
      'type',
    ]);
  });

  it('너무 긴 메모는 거절한다', () => {
    assert.equal(
      entryDraftSchema.safeParse({ ...valid, description: 'a'.repeat(201) }).success,
      false
    );
  });
});

describe('toNewEntry', () => {
  it('날짜를 기기 로컬 자정의 Timestamp로 바꾸고 작성자를 붙인다', () => {
    const entry = toNewEntry(entryDraftSchema.parse(valid), 'uid-1');
    const date = entry.date.toDate();
    assert.equal(entry.createdBy, 'uid-1');
    assert.deepEqual(
      [date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()],
      [2026, 10, 30, 0]
    );
    assert.equal(entry.amount, 9000);
  });

  it('AI가 고른 카테고리 출처는 내역에 이어 붙이고, 없으면 필드를 만들지 않는다', () => {
    const fromAi = toNewEntry(entryDraftSchema.parse({ ...valid, categorySource: 'ai' }), 'uid-1');
    assert.equal(fromAi.categorySource, 'ai');
    const byUser = toNewEntry(entryDraftSchema.parse(valid), 'uid-1');
    assert.equal('categorySource' in byUser, false);
  });

  it('정해진 값이 아닌 카테고리 출처는 거절한다', () => {
    assert.equal(entryDraftSchema.safeParse({ ...valid, categorySource: 'user' }).success, false);
  });
});

describe('duplicateScopeRange', () => {
  it('날짜가 없으면 null', () => {
    assert.equal(duplicateScopeRange([]), null);
  });

  it('가장 이른 날 하루 전 0시 ~ 가장 늦은 날 하루 뒤 끝', () => {
    const range = duplicateScopeRange(['2026-11-10', '2026-11-03', '2026-11-07']);
    assert.ok(range);
    assert.deepEqual(
      [range.start.getMonth(), range.start.getDate(), range.start.getHours()],
      [10, 2, 0]
    );
    assert.deepEqual(
      [range.end.getMonth(), range.end.getDate(), range.end.getHours()],
      [10, 11, 23]
    );
  });
});
