import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import { Timestamp } from 'firebase/firestore';
import type { User } from '@/types';
import {
  isRestorablePath,
  isRestoredData,
  isSnapshotQuery,
  parseSnapshot,
  restoreQueries,
  serializeSnapshot,
  SNAPSHOT_MAX_AGE_MS,
  type SessionSnapshot,
} from '../session-snapshot';

const NOW = 1_800_000_000_000;
const createdAt = new Timestamp(1_700_000_000, 123_000_000);
const user: User = {
  uid: 'me',
  email: 'me@test.com',
  displayName: '나',
  photoURL: null,
  coupleId: 'c1',
  createdAt,
};
const snapshot = (updatedAt = NOW): SessionSnapshot => ({
  user,
  queries: [
    {
      key: ['cashbookEntries', 'c1', 2026, 11],
      data: [{ id: 'e1', amount: 1000, date: createdAt, categorySource: null }],
      updatedAt,
    },
    { key: ['cashflowSettings', 'c1'], data: null, updatedAt },
  ],
});

test('저장했다 읽어도 Timestamp 는 메서드까지 그대로다', () => {
  const restored = parseSnapshot(serializeSnapshot(snapshot(), 'b1'), NOW, 'b1');
  assert.deepEqual(restored, snapshot());
  const [entry] = restored!.queries[0].data as { date: Timestamp }[];
  assert.ok(entry.date instanceof Timestamp);
  assert.equal(entry.date.toMillis(), createdAt.toMillis());
});

test('다른 빌드가 남긴 것·깨진 것·커플이 없는 것은 버린다', () => {
  assert.equal(parseSnapshot(serializeSnapshot(snapshot(), 'old'), NOW, 'new'), null);
  assert.equal(parseSnapshot('{깨짐', NOW, 'b1'), null);
  assert.equal(parseSnapshot(undefined, NOW, 'b1'), null);
  const noCouple = { ...snapshot(), user: { ...user, coupleId: null } };
  assert.equal(parseSnapshot(serializeSnapshot(noCouple, 'b1'), NOW, 'b1'), null);
});

test('오래된 조회는 되살리지 않는다', () => {
  const old = serializeSnapshot(snapshot(NOW - SNAPSHOT_MAX_AGE_MS), 'b1');
  assert.deepEqual(parseSnapshot(old, NOW, 'b1')?.queries, []);
});

test('지금 로그인한 사람·커플의 탭 화면 조회만 저장한다', () => {
  const saved = (key: unknown[]) => isSnapshotQuery(key, 'me', 'c1');
  assert.ok(saved(['cashbookEntries', 'c1', 2026, 11]));
  assert.ok(saved(['cashbookEntries', 'c1', 'range', 'a', 'b']));
  assert.ok(saved(['cashbookCategories', 'c1']));
  assert.ok(saved(['cashbookPredictions', 'c1', 'active', 'a']));
  assert.ok(saved(['cashbook-display-settings', 'me']));

  assert.ok(!saved(['cashbookEntries', 'other', 2026, 11]));
  assert.ok(!saved(['cashbook-display-settings', 'other']));
  assert.ok(!saved(['cashbookEntries', 'c1', 'duplicate-scope', 'a', 'b']));
  assert.ok(!saved(['cashbookEntries', 'c1', 'category-hints', 3]));
  assert.ok(!saved(['cashbookPredictions', 'c1', 'range', 'a', 'b']));
  // 값이 옛것이면 위저드가 새 플랜을 만들거나 항목 금액을 0으로 덮는다
  for (const name of ['annualPlan', 'annualPlanItems', 'previousYearPlan']) {
    assert.ok(!saved([name, 'c1', 'p1']), name);
  }
  assert.ok(!saved(['hasAnyEntries', 'c1']));
});

test('탭 화면과 루트에서만 되살린다', () => {
  assert.ok(isRestorablePath('/'));
  assert.ok(isRestorablePath('/inner/cashbook'));
  assert.ok(isRestorablePath('/inner/cashbook/history'));
  assert.ok(isRestorablePath('/inner/cashbook/cashflow'));
  assert.ok(!isRestorablePath('/inner/cashbook/plan/annual/wizard'));
  assert.ok(!isRestorablePath('/settings/profile'));
});

test('되살린 조회는 받은 시각을 유지하고, 다시 받아야 하는 상태가 된다', () => {
  const client = new QueryClient();
  const updatedAt = Date.now() - 5000;
  restoreQueries(client, snapshot(updatedAt).queries);
  const state = client.getQueryState(['cashbookEntries', 'c1', 2026, 11]);
  assert.equal(state?.dataUpdatedAt, updatedAt);
  assert.equal(state?.isInvalidated, true);
  assert.equal(client.getQueryState(['cashflowSettings', 'c1'])?.data, null);
  assert.ok(isRestoredData(updatedAt - 60_000));
  assert.ok(!isRestoredData(Date.now()));
  client.clear();
});
