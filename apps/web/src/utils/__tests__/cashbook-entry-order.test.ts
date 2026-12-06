import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compareEntriesByTime } from '../cashbook-entry-order';

const at = (iso: string) => ({ toMillis: () => new Date(iso).getTime() });
const entry = (id: string, date: string, createdAt: string) => ({
  id,
  date: at(date),
  createdAt: at(createdAt),
});

describe('compareEntriesByTime', () => {
  it('날짜 시각이 다르면 그 순서를 따른다', () => {
    const list = [
      entry('morning', '2026-12-05T09:00:00', '2026-12-05T20:00:00'),
      entry('evening', '2026-12-05T19:00:00', '2026-12-05T19:01:00'),
    ];
    assert.deepEqual(
      list.sort(compareEntriesByTime).map((e) => e.id),
      ['morning', 'evening']
    );
  });

  it('날짜 시각이 같으면(자정으로 저장된 내역 등) 기록한 순서를 따른다', () => {
    const list = [
      entry('second', '2026-12-05T00:00:00', '2026-12-05T10:05:00'),
      entry('third', '2026-12-05T00:00:00', '2026-12-05T21:30:00'),
      entry('first', '2026-12-05T00:00:00', '2026-12-05T08:00:00'),
    ];
    assert.deepEqual(
      list.sort(compareEntriesByTime).map((e) => e.id),
      ['first', 'second', 'third']
    );
    // 최신순은 부호만 뒤집는다 — 방금 기록한 내역이 맨 위
    assert.deepEqual(
      list.sort((a, b) => -compareEntriesByTime(a, b)).map((e) => e.id),
      ['third', 'second', 'first']
    );
  });

  it('기록 시각이 아직 없는 내역(저장 직후 낙관적 항목)은 가장 최근으로 본다', () => {
    const pending = { id: 'pending', date: at('2026-12-05T00:00:00'), createdAt: null };
    const list = [pending, entry('old', '2026-12-05T00:00:00', '2026-12-05T08:00:00')];
    assert.deepEqual(
      list.sort(compareEntriesByTime).map((e) => e.id),
      ['old', 'pending']
    );
  });
});
