import dayjs, { type Dayjs } from 'dayjs';
import type { AdminUserRow } from '@/services/admin';

/** 코호트를 묶는 단위(docs/pages/06-admin.md 「코호트 탭」). */
export type AdminCohortUnit = 'week' | 'month';

/** 한 가입 기간(또는 전체)의 인원 집계. sameDayChurn + laterChurn + active = signups. */
export type AdminCohortStats = {
  signups: number;
  coupled: number;
  recorded: number;
  sameDayChurn: number;
  laterChurn: number;
  active: number;
};

export type AdminCohortRow = AdminCohortStats & {
  /** 기간 시작일(YYYY-MM-DD) */
  key: string;
  label: string;
  /** 가입한 지 7일이 안 된 사람이 섞일 수 있는 기간 — 활동 비율이 실제보다 높게 보인다 */
  observing: boolean;
};

export type AdminCohorts = {
  rows: AdminCohortRow[];
  total: AdminCohortStats;
};

/** 「최근 7일 활동」 기준 일수. 요약 카드와 같다. */
const ACTIVE_DAYS = 7;
/** 마지막 활동이 가입 후 이 시간(ms) 안이면 「당일 이탈」로 본다. */
const SAME_DAY_MS = 24 * 60 * 60 * 1000;

function emptyStats(): AdminCohortStats {
  return { signups: 0, coupled: 0, recorded: 0, sameDayChurn: 0, laterChurn: 0, active: 0 };
}

/** 기간 시작 시각. 주는 월요일 시작(dayjs 로케일 설정과 무관하게 직접 계산). */
function periodStart(d: Dayjs, unit: AdminCohortUnit): Dayjs {
  if (unit === 'month') return d.startOf('month');
  return d.startOf('day').subtract((d.day() + 6) % 7, 'day');
}

function nextPeriod(start: Dayjs, unit: AdminCohortUnit): Dayjs {
  return unit === 'month' ? start.add(1, 'month') : start.add(7, 'day');
}

function periodLabel(start: Dayjs, unit: AdminCohortUnit): string {
  if (unit === 'month') return start.format('YYYY.MM');
  return `${start.format('YYYY.MM.DD')} ~ ${start.add(6, 'day').format('MM.DD')}`;
}

function addUser(stats: AdminCohortStats, u: AdminUserRow, created: Dayjs, now: Dayjs): void {
  stats.signups += 1;
  if (u.coupleId && u.partnerEmail) stats.coupled += 1;
  if (u.myEntryCount > 0) stats.recorded += 1;

  const last = u.lastActiveAt ? dayjs(u.lastActiveAt) : null;
  if (last && last.isAfter(now.subtract(ACTIVE_DAYS, 'day'))) stats.active += 1;
  else if (!last || last.valueOf() - created.valueOf() < SAME_DAY_MS) stats.sameDayChurn += 1;
  else stats.laterChurn += 1;
}

/**
 * 가입 기간별 코호트. 가장 이른 가입 기간부터 이번 기간까지 빈 기간도 포함해 최신순으로 돌려준다.
 * 가입일이 없는 계정은 세지 않는다.
 */
export function buildAdminCohorts(
  users: AdminUserRow[],
  unit: AdminCohortUnit,
  now: Dayjs
): AdminCohorts {
  const total = emptyStats();
  const byKey = new Map<string, AdminCohortStats>();
  let earliest: Dayjs | null = null;

  for (const u of users) {
    if (!u.createdAt) continue;
    const created = dayjs(u.createdAt);
    const start = periodStart(created, unit);
    const key = start.format('YYYY-MM-DD');
    const stats = byKey.get(key) ?? emptyStats();
    byKey.set(key, stats);
    addUser(stats, u, created, now);
    addUser(total, u, created, now);
    if (!earliest || start.isBefore(earliest)) earliest = start;
  }

  const rows: AdminCohortRow[] = [];
  if (earliest) {
    const current = periodStart(now, unit);
    for (let start = earliest; !start.isAfter(current); start = nextPeriod(start, unit)) {
      const key = start.format('YYYY-MM-DD');
      rows.push({
        key,
        label: periodLabel(start, unit),
        observing: nextPeriod(start, unit).add(ACTIVE_DAYS, 'day').isAfter(now),
        ...(byKey.get(key) ?? emptyStats()),
      });
    }
    rows.reverse();
  }

  return { rows, total };
}

/** 가입 대비 비율(정수 %). 가입이 0이면 null. */
export function cohortPercent(count: number, signups: number): number | null {
  return signups > 0 ? Math.round((count / signups) * 100) : null;
}
