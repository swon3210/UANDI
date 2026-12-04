import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_ENTRIES } from '../../ai/parse-entries-core';
import { ASSISTANT_ENTRIES_MAX, assistantActionSchema } from '../protocol';

const entry = {
  type: 'expense' as const,
  amount: 9000,
  category: '식비',
  description: '김치찌개',
  date: '2026-12-04',
  confidence: 0.9,
};

function entriesAction(count: number) {
  return {
    type: 'entries' as const,
    entries: Array.from({ length: count }, (_, i) => ({ ...entry, sourceIndex: i % 4 })),
    fileKind: 'card' as const,
    failedCount: 0,
    totalCount: 4,
  };
}

describe('assistantActionSchema — entries', () => {
  it('여러 장에서 읽어 합친 내역은 호출 하나의 상한(MAX_ENTRIES)을 넘어도 받는다', () => {
    // 빽빽한 내역 스크린샷 4장 × 30여 건
    const result = assistantActionSchema.safeParse(entriesAction(MAX_ENTRIES + 20));
    assert.equal(result.success, true);
  });

  it('첨부 수로도 설명되지 않는 양은 받지 않는다', () => {
    const result = assistantActionSchema.safeParse(entriesAction(ASSISTANT_ENTRIES_MAX + 1));
    assert.equal(result.success, false);
  });
});
