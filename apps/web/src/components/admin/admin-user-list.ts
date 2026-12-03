import dayjs, { type Dayjs } from 'dayjs';
import type { AdminUserRow } from '@/services/admin';

export type AdminSortKey = 'name' | 'createdAt' | 'lastActiveAt' | 'myEntryCount' | 'lastEntryAt';
export type AdminSortDir = 'asc' | 'desc';
export type AdminSort = { key: AdminSortKey; dir: AdminSortDir };

export const DEFAULT_ADMIN_SORT: AdminSort = { key: 'lastActiveAt', dir: 'desc' };

/** 이름·이메일·커플 상대 이메일에서 대소문자 무시 부분 일치. */
export function filterAdminUsers(users: AdminUserRow[], query: string): AdminUserRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return users;
  return users.filter((u) =>
    [u.displayName, u.email, u.partnerEmail].some((v) => v?.toLowerCase().includes(q))
  );
}

function sortValue(u: AdminUserRow, key: AdminSortKey): string | number | null {
  switch (key) {
    case 'name':
      return (u.displayName || u.email || '').toLowerCase() || null;
    case 'myEntryCount':
      return u.myEntryCount;
    default:
      return u[key];
  }
}

/**
 * 사용 상태(docs/pages/06-admin.md 「상태 필터」). 서로 겹치지 않고 합치면 전체다.
 * - active: 지금 쓰는 사람 — 최근 활동이 7일 안
 * - lapsed: 쓰다가 멈춘 사람 — 최근 7일 활동이 없고, 가입 24시간 뒤에도 쓴 적이 있다
 * - never-returned: 가입만 하고 안 온 사람 — 최근 7일 활동이 없고, 마지막 활동이 가입 후 24시간 안
 */
export type AdminUserStatus = 'active' | 'lapsed' | 'never-returned';
export type AdminStatusFilter = 'all' | AdminUserStatus;

/** 「최근 7일 활동」 기준 일수. 요약 카드와 같다. */
export const ADMIN_ACTIVE_DAYS = 7;
/** 마지막 활동이 가입 후 이 시간(ms) 안이면 가입만 하고 안 온 것으로 본다. */
const RETURN_WINDOW_MS = 24 * 60 * 60 * 1000;

export function adminUserStatus(u: AdminUserRow, now: Dayjs): AdminUserStatus {
  const last = u.lastActiveAt ? dayjs(u.lastActiveAt) : null;
  if (!last) return 'never-returned';
  if (last.isAfter(now.subtract(ADMIN_ACTIVE_DAYS, 'day'))) return 'active';
  // 가입일을 모르면 돌아왔는지 가릴 수 없다 — 활동 기록이 있으니 쓰다가 멈춘 쪽으로 둔다
  if (!u.createdAt) return 'lapsed';
  return last.valueOf() - dayjs(u.createdAt).valueOf() < RETURN_WINDOW_MS
    ? 'never-returned'
    : 'lapsed';
}

/** 상태별 인원수(칩에 표시). */
export function countAdminUserStatuses(
  users: AdminUserRow[],
  now: Dayjs
): Record<AdminStatusFilter, number> {
  const counts: Record<AdminStatusFilter, number> = {
    all: users.length,
    active: 0,
    lapsed: 0,
    'never-returned': 0,
  };
  for (const u of users) counts[adminUserStatus(u, now)] += 1;
  return counts;
}

export function filterAdminUsersByStatus(
  users: AdminUserRow[],
  status: AdminStatusFilter,
  now: Dayjs
): AdminUserRow[] {
  if (status === 'all') return users;
  return users.filter((u) => adminUserStatus(u, now) === status);
}

/** 값이 없는 행(null)은 방향과 관계없이 항상 맨 뒤로 보낸다. */
export function sortAdminUsers(users: AdminUserRow[], sort: AdminSort): AdminUserRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...users].sort((a, b) => {
    const va = sortValue(a, sort.key);
    const vb = sortValue(b, sort.key);
    if (va === null && vb === null) return 0;
    if (va === null) return 1;
    if (vb === null) return -1;
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * sign;
    return String(va).localeCompare(String(vb), 'ko') * sign;
  });
}

/** 같은 열을 다시 누르면 방향을 뒤집고, 다른 열은 이름만 오름차순·나머지는 내림차순으로 시작한다. */
export function nextAdminSort(current: AdminSort, key: AdminSortKey): AdminSort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'name' ? 'asc' : 'desc' };
}

/** 공지 푸시 대상 빠른 선택(docs/pages/10-announcement-push.md). */
export type AdminQuickSelect = 'all' | 'android' | 'ios' | 'solo';

/** 빠른 선택 조건에 맞는 사용자 uid. 선택을 이 결과로 바꾼다(누적 아님). */
export function selectAdminUsers(users: AdminUserRow[], preset: AdminQuickSelect): string[] {
  const match = (u: AdminUserRow) => {
    switch (preset) {
      case 'all':
        return true;
      case 'android':
      case 'ios':
        return u.platforms.some((p) => p.name === preset);
      case 'solo':
        // 커플 미연결 또는 상대 대기 중
        return !u.partnerEmail;
    }
  };
  return users.filter(match).map((u) => u.uid);
}
