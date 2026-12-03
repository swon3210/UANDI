'use client';

import { useState } from 'react';
import dayjs from 'dayjs';
import { ArrowDown, ArrowUp, ArrowUpDown, Search, Users } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage, Badge, Button, EmptyState, Input } from '@uandi/ui';
import type { AdminUserRow } from '@/services/admin';
import {
  countAdminUserStatuses,
  DEFAULT_ADMIN_SORT,
  filterAdminUsers,
  filterAdminUsersByStatus,
  nextAdminSort,
  sortAdminUsers,
  type AdminSort,
  type AdminSortKey,
  type AdminStatusFilter,
} from './admin-user-list';

/** 사진이 없을 때 보여줄 이니셜(이름 → 이메일 순). */
function initialOf(u: AdminUserRow): string {
  return (u.displayName || u.email || '?').trim().charAt(0).toUpperCase();
}

function formatDate(iso: string | null, withTime = false): string {
  if (!iso) return '-';
  return dayjs(iso).format(withTime ? 'YYYY.MM.DD HH:mm' : 'YYYY.MM.DD');
}

const PLATFORM_LABELS: Record<string, string> = { android: 'Android', ios: 'iOS', web: '웹' };

/** 상태 필터 칩(docs/pages/06-admin.md 「상태 필터」). hint 는 마우스를 올렸을 때 보이는 기준 설명. */
const STATUS_FILTERS: { value: AdminStatusFilter; label: string; hint: string }[] = [
  { value: 'all', label: '전체', hint: '모든 사용자' },
  { value: 'active', label: '지금 쓰는 사람', hint: '최근 7일 안에 활동한 사람' },
  {
    value: 'lapsed',
    label: '쓰다가 멈춘 사람',
    hint: '가입 24시간 뒤에도 썼지만 최근 7일은 활동이 없는 사람',
  },
  {
    value: 'never-returned',
    label: '가입만 하고 안 온 사람',
    hint: '가입 후 24시간 안에만 쓰고 최근 7일은 활동이 없는 사람',
  },
];

function SortableHeader({
  label,
  sortKey,
  sort,
  onSort,
  align = 'left',
}: {
  label: string;
  sortKey: AdminSortKey;
  sort: AdminSort;
  onSort: (key: AdminSortKey) => void;
  align?: 'left' | 'right';
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th
      className={`px-3 py-2 font-medium ${align === 'right' ? 'text-right' : ''}`}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <Button
        variant="ghost"
        size="sm"
        data-testid={`admin-sort-${sortKey}`}
        className={`h-auto gap-1 px-1 py-0.5 text-xs font-medium ${active ? 'text-foreground' : 'text-muted-foreground'}`}
        onClick={() => onSort(sortKey)}
      >
        {label}
        <Icon size={12} />
      </Button>
    </th>
  );
}

export type AdminUserTableProps = {
  users: AdminUserRow[];
  /** 기준 시각(스토리·테스트 고정용). 기본은 지금. */
  now?: string;
  /** 처음 고른 상태 칩(스토리 고정용). 기본은 전체. */
  initialStatus?: AdminStatusFilter;
};

/**
 * 사용자별 현황 표. 열 머리글로 정렬하고 이름·이메일 검색과 사용 상태 칩으로 좁힌다.
 * 가계부 내용 없이 건수만 보여준다.
 */
export function AdminUserTable({ users, now, initialStatus = 'all' }: AdminUserTableProps) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<AdminStatusFilter>(initialStatus);
  const [sort, setSort] = useState<AdminSort>(DEFAULT_ADMIN_SORT);

  if (users.length === 0) {
    return (
      <EmptyState
        icon={<Users />}
        title="아직 가입한 사용자가 없어요"
        description="가입자가 생기면 여기에 표시돼요"
      />
    );
  }

  const baseTime = now ? dayjs(now) : dayjs();
  const statusCounts = countAdminUserStatuses(users, baseTime);
  const visible = sortAdminUsers(
    filterAdminUsers(filterAdminUsersByStatus(users, status, baseTime), query),
    sort
  );
  const narrowed = Boolean(query) || status !== 'all';
  const onSort = (key: AdminSortKey) => setSort((current) => nextAdminSort(current, key));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름·이메일 검색"
            aria-label="사용자 검색"
            data-testid="admin-user-search"
            className="pl-9"
          />
        </div>
        <p className="shrink-0 text-xs text-muted-foreground" data-testid="admin-user-count">
          {narrowed ? `${visible.length}명 / 전체 ${users.length}명` : `전체 ${users.length}명`}
        </p>
      </div>

      <div className="flex flex-wrap gap-1" role="group" aria-label="사용 상태로 좁히기">
        {STATUS_FILTERS.map((f) => (
          <Button
            key={f.value}
            size="sm"
            variant={status === f.value ? 'secondary' : 'ghost'}
            aria-pressed={status === f.value}
            title={f.hint}
            data-testid={`admin-status-filter-${f.value}`}
            onClick={() => setStatus(f.value)}
          >
            {f.label} <span className="tabular-nums">{statusCounts[f.value]}</span>
          </Button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[880px] text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              <SortableHeader label="사용자" sortKey="name" sort={sort} onSort={onSort} />
              <SortableHeader label="가입일" sortKey="createdAt" sort={sort} onSort={onSort} />
              <SortableHeader
                label="최근 활동"
                sortKey="lastActiveAt"
                sort={sort}
                onSort={onSort}
              />
              <th className="px-3 py-2 font-medium">커플</th>
              <SortableHeader
                label="기록 (본인/커플)"
                sortKey="myEntryCount"
                sort={sort}
                onSort={onSort}
                align="right"
              />
              <SortableHeader
                label="마지막 기록"
                sortKey="lastEntryAt"
                sort={sort}
                onSort={onSort}
              />
              <th className="px-3 py-2 font-medium">플랫폼</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sm text-muted-foreground">
                  {query.trim()
                    ? `「${query.trim()}」와 일치하는 사용자가 없어요`
                    : '해당하는 사용자가 없어요'}
                </td>
              </tr>
            ) : (
              visible.map((u) => (
                <tr key={u.uid} data-testid="admin-user-row" className="border-t border-border">
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-9 w-9 shrink-0" data-testid="admin-user-avatar">
                        <AvatarImage src={u.photoURL ?? undefined} alt={u.displayName ?? ''} />
                        <AvatarFallback className="text-xs">{initialOf(u)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="font-medium">{u.displayName || '이름 없음'}</p>
                        <p data-testid="admin-user-email" className="text-xs text-muted-foreground">
                          {u.email ?? u.uid}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2 tabular-nums">{formatDate(u.createdAt)}</td>
                  <td className="px-3 py-2 tabular-nums">{formatDate(u.lastActiveAt, true)}</td>
                  <td className="px-3 py-2">
                    {u.partnerEmail ? (
                      <span className="text-xs">{u.partnerEmail}</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {u.coupleId ? '상대 대기 중' : '미연결'}
                      </span>
                    )}
                  </td>
                  <td
                    data-testid="admin-user-entries"
                    className="px-3 py-2 text-right tabular-nums"
                  >
                    {u.myEntryCount} / {u.coupleEntryCount}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{formatDate(u.lastEntryAt)}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1" data-testid="admin-user-platforms">
                      {u.platforms.length === 0 ? (
                        <span className="text-xs text-muted-foreground">-</span>
                      ) : (
                        u.platforms.map((p) => (
                          <Badge
                            key={p.name}
                            variant="secondary"
                            title={
                              p.lastSeenAt
                                ? `마지막 사용 ${formatDate(p.lastSeenAt, true)}`
                                : '푸시 알림 토큰으로 확인'
                            }
                          >
                            {PLATFORM_LABELS[p.name] ?? p.name}
                          </Badge>
                        ))
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
