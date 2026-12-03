import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import dayjs from 'dayjs';
import type { AdminUserRow } from '@/services/admin';
import {
  adminUserStatus,
  countAdminUserStatuses,
  filterAdminUsers,
  filterAdminUsersByStatus,
} from '@/components/admin/admin-user-list';

/** 상태 분류가 읽는 필드만 채운 사용자. */
function user(uid: string, createdAt: string | null, lastActiveAt: string | null): AdminUserRow {
  return {
    uid,
    email: `${uid}@example.com`,
    displayName: uid,
    photoURL: null,
    createdAt,
    lastActiveAt,
    coupleId: null,
    partnerEmail: null,
    myEntryCount: 0,
    coupleEntryCount: 0,
    lastEntryAt: null,
    platforms: [],
  };
}

const NOW = dayjs('2026-11-25T12:00:00');
const CREATED = '2026-10-05T10:00:00';

describe('adminUserStatus', () => {
  it('최근 7일 안에 활동했으면 지금 쓰는 사람', () => {
    assert.equal(adminUserStatus(user('a', CREATED, '2026-11-20T08:00:00'), NOW), 'active');
    // 방금 가입해 한 번만 쓴 사람도 7일이 지나기 전에는 지금 쓰는 사람이다
    assert.equal(
      adminUserStatus(user('b', '2026-11-24T09:00:00', '2026-11-24T09:05:00'), NOW),
      'active'
    );
  });

  it('정확히 7일 전 활동은 최근 7일 활동이 아니다(요약 카드와 같은 기준)', () => {
    assert.equal(adminUserStatus(user('a', CREATED, '2026-11-18T12:00:00'), NOW), 'lapsed');
    assert.equal(adminUserStatus(user('b', CREATED, '2026-11-18T12:00:01'), NOW), 'active');
  });

  it('가입 24시간 안이 마지막 활동이면 가입만 하고 안 온 사람, 그 뒤에도 썼으면 쓰다가 멈춘 사람', () => {
    assert.equal(adminUserStatus(user('a', CREATED, '2026-10-05T10:20:00'), NOW), 'never-returned');
    assert.equal(adminUserStatus(user('b', CREATED, '2026-10-06T09:59:59'), NOW), 'never-returned');
    assert.equal(adminUserStatus(user('c', CREATED, '2026-10-06T10:00:00'), NOW), 'lapsed');
    assert.equal(adminUserStatus(user('d', CREATED, '2026-10-20T10:00:00'), NOW), 'lapsed');
  });

  it('활동 기록이 없으면 가입만 하고 안 온 사람, 가입일만 없으면 쓰다가 멈춘 사람', () => {
    assert.equal(adminUserStatus(user('a', CREATED, null), NOW), 'never-returned');
    assert.equal(adminUserStatus(user('b', null, null), NOW), 'never-returned');
    assert.equal(adminUserStatus(user('c', null, '2026-10-20T10:00:00'), NOW), 'lapsed');
  });
});

describe('countAdminUserStatuses / filterAdminUsersByStatus', () => {
  const users = [
    user('active-1', CREATED, '2026-11-24T08:00:00'),
    user('active-2', CREATED, '2026-11-20T08:00:00'),
    user('lapsed', CREATED, '2026-10-20T10:00:00'),
    user('bounced', CREATED, '2026-10-05T10:20:00'),
    user('silent', CREATED, null),
  ];

  it('세 상태는 겹치지 않고 합치면 전체다', () => {
    const counts = countAdminUserStatuses(users, NOW);
    assert.deepEqual(counts, { all: 5, active: 2, lapsed: 1, 'never-returned': 2 });
    assert.equal(counts.active + counts.lapsed + counts['never-returned'], counts.all);
  });

  it('고른 상태의 사용자만 돌려주고, 전체는 그대로 돌려준다', () => {
    const uids = (status: Parameters<typeof filterAdminUsersByStatus>[1]) =>
      filterAdminUsersByStatus(users, status, NOW).map((u) => u.uid);
    assert.deepEqual(uids('all'), ['active-1', 'active-2', 'lapsed', 'bounced', 'silent']);
    assert.deepEqual(uids('active'), ['active-1', 'active-2']);
    assert.deepEqual(uids('lapsed'), ['lapsed']);
    assert.deepEqual(uids('never-returned'), ['bounced', 'silent']);
  });

  it('검색과 함께 쓰면 둘 다 만족하는 사용자만 남는다', () => {
    const result = filterAdminUsers(filterAdminUsersByStatus(users, 'active', NOW), 'ACTIVE-2');
    assert.deepEqual(
      result.map((u) => u.uid),
      ['active-2']
    );
    assert.deepEqual(
      filterAdminUsers(filterAdminUsersByStatus(users, 'lapsed', NOW), 'active'),
      []
    );
  });
});
