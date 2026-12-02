'use client';

import { useState } from 'react';
import dayjs from 'dayjs';
import { Users } from 'lucide-react';
import { Badge, Button, EmptyState } from '@uandi/ui';
import type { AdminUserRow } from '@/services/admin';
import {
  buildAdminCohorts,
  cohortPercent,
  type AdminCohortStats,
  type AdminCohortUnit,
} from './admin-cohorts';

const UNITS: { value: AdminCohortUnit; label: string }[] = [
  { value: 'week', label: '주별' },
  { value: 'month', label: '월별' },
];

const COLUMNS: { key: Exclude<keyof AdminCohortStats, 'signups'>; label: string; slug: string }[] =
  [
    { key: 'coupled', label: '커플 연결', slug: 'coupled' },
    { key: 'recorded', label: '기록 1건 이상', slug: 'recorded' },
    { key: 'sameDayChurn', label: '당일 이탈', slug: 'same-day' },
    { key: 'laterChurn', label: '이후 이탈', slug: 'later' },
    { key: 'active', label: '최근 7일 활동', slug: 'active' },
  ];

/** 가입·비율 칸들. 가입이 0이면 비율 칸은 '-'. */
function StatCells({ stats }: { stats: AdminCohortStats }) {
  return (
    <>
      <td data-testid="admin-cohort-signups" className="px-3 py-2 text-right tabular-nums">
        {stats.signups}
      </td>
      {COLUMNS.map((col) => {
        const percent = cohortPercent(stats[col.key], stats.signups);
        return (
          <td
            key={col.key}
            data-testid={`admin-cohort-${col.slug}`}
            className="px-3 py-2 text-right tabular-nums"
          >
            {percent === null ? (
              <span className="text-muted-foreground">-</span>
            ) : (
              <>
                {stats[col.key]} <span className="text-muted-foreground">({percent}%)</span>
              </>
            )}
          </td>
        );
      })}
    </>
  );
}

export type AdminCohortTableProps = {
  users: AdminUserRow[];
  /** 기준 시각(스토리·테스트 고정용). 기본은 지금. */
  now?: string;
};

/**
 * 가입 기간별 코호트 표(docs/pages/06-admin.md 「코호트 탭」).
 * 가입자는 느는데 활동이 늘지 않을 때, 유입이 줄어서인지 이탈(당일/이후)이 많아서인지 본다.
 */
export function AdminCohortTable({ users, now }: AdminCohortTableProps) {
  const [unit, setUnit] = useState<AdminCohortUnit>('week');
  const { rows, total } = buildAdminCohorts(users, unit, now ? dayjs(now) : dayjs());

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<Users />}
        title="아직 가입한 사용자가 없어요"
        description="가입자가 생기면 가입 시기별로 묶어 보여줘요"
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1" role="group" aria-label="묶는 단위">
        {UNITS.map((u) => (
          <Button
            key={u.value}
            size="sm"
            variant={unit === u.value ? 'secondary' : 'ghost'}
            aria-pressed={unit === u.value}
            data-testid={`admin-cohort-unit-${u.value}`}
            onClick={() => setUnit(u.value)}
          >
            {u.label}
          </Button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table data-testid="admin-cohort-table" className="w-full min-w-[760px] text-sm">
          <thead className="bg-muted text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium">
                {unit === 'week' ? '가입 주' : '가입 월'}
              </th>
              <th className="px-3 py-2 text-right font-medium">가입</th>
              {COLUMNS.map((col) => (
                <th key={col.key} className="px-3 py-2 text-right font-medium">
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} data-testid="admin-cohort-row" className="border-t border-border">
                <td data-testid="admin-cohort-period" className="px-3 py-2 tabular-nums">
                  <span className="whitespace-nowrap">{row.label}</span>
                  {row.observing ? (
                    <Badge
                      variant="secondary"
                      className="ml-2"
                      data-testid="admin-cohort-observing"
                      title="가입한 지 7일이 안 된 사람이 섞여 활동 비율이 높게 보여요"
                    >
                      관찰 중
                    </Badge>
                  ) : null}
                </td>
                <StatCells stats={row} />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr
              data-testid="admin-cohort-total"
              className="border-t border-border bg-muted/50 font-medium"
            >
              <td className="px-3 py-2">전체</td>
              <StatCells stats={total} />
            </tr>
          </tfoot>
        </table>
      </div>

      <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
        <li>괄호 안은 그 기간 가입자 대비 비율이에요. 커플 연결·기록은 지금 시점 값이에요.</li>
        <li>당일 이탈: 최근 7일 활동이 없고, 마지막 활동이 가입 후 24시간 안인 사람</li>
        <li>이후 이탈: 최근 7일 활동이 없고, 가입 24시간이 지난 뒤에도 쓴 적이 있는 사람</li>
        <li>
          관찰 중: 가입한 지 7일이 안 된 사람이 섞일 수 있는 기간이라 활동 비율이 실제보다 높게
          보여요
        </li>
      </ul>
    </div>
  );
}
