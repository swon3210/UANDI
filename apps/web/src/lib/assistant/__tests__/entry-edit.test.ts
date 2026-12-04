import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ENTRY_EDIT_MAX_RANGE_MONTHS,
  changesForEntry,
  entryEditRange,
  matchEntriesForEdit,
  type EditableEntry,
} from '@/lib/assistant/entry-edit';

const entry = (over: Partial<EditableEntry>): EditableEntry => ({
  id: 'e',
  type: 'expense',
  amount: 10000,
  category: '식비',
  description: '',
  date: '2026-10-10',
  ...over,
});

const NO_FILTER = { type: null, category: null, keyword: null, amount: null };

describe('entryEditRange', () => {
  it('달을 말하면 그 달 전체', () => {
    assert.deepEqual(
      entryEditRange({ month: '2026-02', startDate: null, endDate: null }, '2026-12-04'),
      {
        start: '2026-02-01',
        end: '2026-02-28',
      }
    );
  });

  it('기간을 말하지 않으면 오늘까지 최근 3개월', () => {
    assert.deepEqual(
      entryEditRange({ month: null, startDate: null, endDate: null }, '2026-12-04'),
      {
        start: '2026-09-05',
        end: '2026-12-04',
      }
    );
  });

  it('범위는 그대로 쓰되 너무 길면 끝 날짜에서 상한만큼만 본다', () => {
    assert.deepEqual(
      entryEditRange({ month: null, startDate: '2026-11-01', endDate: '2026-11-10' }, '2026-12-04'),
      { start: '2026-11-01', end: '2026-11-10' }
    );
    const long = entryEditRange(
      { month: null, startDate: '2020-01-01', endDate: '2026-11-30' },
      '2026-12-04'
    );
    assert.equal(long.end, '2026-11-30');
    assert.equal(long.start, `2025-12-01`);
    assert.equal(ENTRY_EDIT_MAX_RANGE_MONTHS, 12);
  });
});

describe('matchEntriesForEdit', () => {
  const entries = [
    entry({
      id: 'a',
      description: '유엠투엠 (UM2M)',
      amount: 200000,
      category: '자기계발',
      date: '2026-10-07',
    }),
    entry({
      id: 'b',
      description: '유엠투엠',
      amount: 50000,
      category: '자기계발',
      date: '2026-10-20',
    }),
    entry({ id: 'c', description: '스타벅스', amount: 5000, category: '카페', date: '2026-10-21' }),
    entry({
      id: 'd',
      type: 'income',
      description: '유엠투엠 환불',
      amount: 200000,
      category: '기타수입',
      date: '2026-10-25',
    }),
  ];

  it('내용 글자는 공백·대소문자를 무시하고 포함 여부로 본다', () => {
    const ids = matchEntriesForEdit(entries, { ...NO_FILTER, keyword: 'um 2m' }).map((e) => e.id);
    assert.deepEqual(ids, ['a']);
  });

  it('여러 조건을 모두 만족하는 것만 고르고 최근 날짜가 위로 온다', () => {
    assert.deepEqual(
      matchEntriesForEdit(entries, { ...NO_FILTER, keyword: '유엠투엠' }).map((e) => e.id),
      ['d', 'b', 'a']
    );
    assert.deepEqual(
      matchEntriesForEdit(entries, {
        type: 'expense',
        category: '자기 계발',
        keyword: '유엠투엠',
        amount: 200000,
      }).map((e) => e.id),
      ['a']
    );
  });

  it('조건이 없으면 기간 안의 내역을 모두 고른다', () => {
    assert.equal(matchEntriesForEdit(entries, NO_FILTER).length, 4);
  });
});

describe('changesForEntry', () => {
  it('지금 값과 다른 것만 남긴다', () => {
    const target = entry({ category: '자기계발', amount: 200000 });
    assert.deepEqual(changesForEntry(target, { category: '운동', amount: 200000 }), {
      category: '운동',
    });
    assert.deepEqual(changesForEntry(target, { category: '자기계발' }), {});
  });
});
