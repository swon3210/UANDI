import type { Meta, StoryObj } from '@storybook/react';
import type { AdminUserRow } from '@/services/admin';
import { AdminCohortTable } from './AdminCohortTable';
import { SAMPLE_ADMIN_USERS } from './admin-fixtures';

const NOW = '2026-11-25T03:00:00.000Z';

/** 코호트 계산이 읽는 필드만 다르게 채운 샘플 사용자(실제 계정 아님). */
function cohortUser(
  uid: string,
  createdAt: string,
  lastActiveAt: string | null,
  extra: Partial<AdminUserRow> = {}
): AdminUserRow {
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
    ...extra,
  };
}

const paired = { coupleId: 'couple', partnerEmail: 'partner@example.com' };

/** 가입은 꾸준한데 대부분 당일에 떠나고, 남는 사람은 커플 연결 + 기록한 사람인 모양 */
const CHURN_HEAVY_USERS: AdminUserRow[] = [
  // 10.05 주 — 4명: 2명 생존(커플·기록), 2명 당일 이탈
  cohortUser('oct-a', '2026-10-05T03:00:00.000Z', '2026-11-24T10:00:00.000Z', {
    ...paired,
    myEntryCount: 120,
  }),
  cohortUser('oct-b', '2026-10-06T03:00:00.000Z', '2026-11-23T10:00:00.000Z', {
    ...paired,
    myEntryCount: 64,
  }),
  cohortUser('oct-c', '2026-10-07T03:00:00.000Z', '2026-10-07T03:20:00.000Z'),
  cohortUser('oct-d', '2026-10-09T03:00:00.000Z', null),
  // 10.19 주 — 3명: 1명 이후 이탈(2주 쓰다 멈춤), 2명 당일 이탈
  cohortUser('oct-e', '2026-10-19T03:00:00.000Z', '2026-11-03T10:00:00.000Z', {
    ...paired,
    myEntryCount: 18,
  }),
  cohortUser('oct-f', '2026-10-20T03:00:00.000Z', '2026-10-20T04:00:00.000Z', {
    coupleId: 'waiting',
  }),
  cohortUser('oct-g', '2026-10-22T03:00:00.000Z', '2026-10-22T03:05:00.000Z'),
  // 11.02 주 — 5명: 1명 생존, 1명 이후 이탈, 3명 당일 이탈
  cohortUser('nov-a', '2026-11-02T03:00:00.000Z', '2026-11-24T22:00:00.000Z', {
    ...paired,
    myEntryCount: 41,
  }),
  cohortUser('nov-b', '2026-11-03T03:00:00.000Z', '2026-11-10T10:00:00.000Z', { myEntryCount: 6 }),
  cohortUser('nov-c', '2026-11-04T03:00:00.000Z', '2026-11-04T03:30:00.000Z'),
  cohortUser('nov-d', '2026-11-05T03:00:00.000Z', '2026-11-05T09:00:00.000Z'),
  cohortUser('nov-e', '2026-11-07T03:00:00.000Z', '2026-11-07T03:10:00.000Z'),
  // 11.16 주(관찰 중) — 2명
  cohortUser('nov-f', '2026-11-17T03:00:00.000Z', '2026-11-17T03:40:00.000Z'),
  cohortUser('nov-g', '2026-11-20T03:00:00.000Z', '2026-11-24T10:00:00.000Z', {
    ...paired,
    myEntryCount: 9,
  }),
  // 11.23 주(관찰 중) — 3명, 방금 가입해 모두 활동으로 잡힘
  cohortUser('nov-h', '2026-11-23T03:00:00.000Z', '2026-11-23T03:10:00.000Z'),
  cohortUser('nov-i', '2026-11-24T03:00:00.000Z', '2026-11-24T03:10:00.000Z'),
  cohortUser('nov-j', '2026-11-24T08:00:00.000Z', '2026-11-25T01:00:00.000Z', {
    ...paired,
    myEntryCount: 2,
  }),
];

const meta: Meta<typeof AdminCohortTable> = {
  title: 'Admin/AdminCohortTable',
  component: AdminCohortTable,
  decorators: [
    (Story) => (
      <div className="max-w-5xl p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AdminCohortTable>;

/** 주별(기본). 가입 0명인 주(10.12, 10.26, 11.09)도 한 줄씩 나오고, 최근 두 주는 「관찰 중」 */
export const Default: Story = { args: { users: CHURN_HEAVY_USERS, now: NOW } };

/** 사용자 탭 스토리와 같은 샘플 4명 — 9월부터라 빈 주가 많이 낀다(월별 전환을 눌러 볼 것) */
export const SparseSignups: Story = { args: { users: SAMPLE_ADMIN_USERS, now: NOW } };

/** 이번 주에 가입한 한 명뿐 — 한 줄 + 관찰 중 */
export const SingleCohort: Story = {
  args: {
    users: [cohortUser('new', '2026-11-24T03:00:00.000Z', '2026-11-24T03:10:00.000Z')],
    now: NOW,
  },
};

/** 가입자가 없을 때 — 빈 상태 */
export const Empty: Story = { args: { users: [], now: NOW } };

/** 좁은 화면 — 표가 가로로 스크롤된다 */
export const Mobile: Story = {
  args: { users: CHURN_HEAVY_USERS, now: NOW },
  parameters: { viewport: { defaultViewport: 'mobile1' } },
  decorators: [
    (Story) => (
      <div className="w-[360px]">
        <Story />
      </div>
    ),
  ],
};
