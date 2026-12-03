import type { Meta, StoryObj } from '@storybook/react';
import type { AdminUserRow } from '@/services/admin';
import { AdminUserTable } from './AdminUserTable';
import { SAMPLE_ADMIN_USERS } from './admin-fixtures';

const NOW = '2026-11-11T00:00:00.000Z';

/** 9월에 가입해 10월 중순까지 쓰다가 멈춘 사람(실제 계정 아님). */
const LAPSED_USER: AdminUserRow = {
  uid: 'uid-e',
  email: 'stopped@example.com',
  displayName: '쓰다 멈춘 사람',
  photoURL: null,
  createdAt: '2026-09-10T02:00:00.000Z',
  lastActiveAt: '2026-10-14T11:20:00.000Z',
  coupleId: 'couple-3',
  partnerEmail: 'partner@example.com',
  myEntryCount: 37,
  coupleEntryCount: 52,
  lastEntryAt: '2026-10-14T11:00:00.000Z',
  platforms: [{ name: 'android', lastSeenAt: '2026-10-14T11:20:00.000Z' }],
};

const USERS = [...SAMPLE_ADMIN_USERS, LAPSED_USER];

const meta: Meta<typeof AdminUserTable> = {
  title: 'Admin/AdminUserTable',
  component: AdminUserTable,
  decorators: [
    (Story) => (
      <div className="max-w-5xl p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AdminUserTable>;

/** 커플 연결·미연결·상대 대기·긴 이메일이 섞인 기본 상태. 상태 칩에 인원수가 붙는다 */
export const Default: Story = { args: { users: USERS, now: NOW } };

/** 「쓰다가 멈춘 사람」을 고른 상태 — 한 명만 남고 결과 수가 「1명 / 전체 5명」 */
export const FilteredLapsed: Story = {
  args: { users: USERS, now: NOW, initialStatus: 'lapsed' },
};

/** 「가입만 하고 안 온 사람」을 고른 상태 — 가입 직후가 마지막이거나 활동 기록이 없는 두 명 */
export const FilteredNeverReturned: Story = {
  args: { users: USERS, now: NOW, initialStatus: 'never-returned' },
};

/** 고른 상태에 해당하는 사람이 없을 때 — 샘플 4명에는 쓰다가 멈춘 사람이 없다 */
export const FilteredNoMatch: Story = {
  args: { users: SAMPLE_ADMIN_USERS, now: NOW, initialStatus: 'lapsed' },
};

/** 좁은 화면 — 칩이 줄바꿈되고 표는 가로로 스크롤된다 */
export const Mobile: Story = {
  args: { users: USERS, now: NOW },
  decorators: [
    (Story) => (
      <div className="w-[360px]">
        <Story />
      </div>
    ),
  ],
};

/** 가입자가 없을 때 */
export const Empty: Story = { args: { users: [] } };
