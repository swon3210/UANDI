import type { AliveTrendPoint, CoreMetricsSnapshot, GaReport } from '@/services/admin-metrics';

// 스토리용 가짜 값. 실제 측정값이 아니다.
const none = { count: 0, of: 0 };

export const SAMPLE_SNAPSHOT: CoreMetricsSnapshot = {
  date: '2026-06-30',
  measuredAt: '2026-06-30T14:12:00.000Z',
  userCount: 100,
  bookCount: { all: 60, couple: 40, solo: 20 },
  alive: { from: '2026-06-24', to: '2026-06-30', all: 24, couple: 18, solo: 6 },
  activation: {
    all: { count: 30, of: 50 },
    couple: { count: 24, of: 34 },
    solo: { count: 6, of: 16 },
  },
  retention: {
    all: { count: 12, of: 40 },
    couple: { count: 10, of: 28 },
    solo: { count: 2, of: 12 },
  },
  connection: { count: 80, of: 100 },
  coViewing: { count: 9, of: 18 },
  rhythm: { all: [20, 6, 4, 3, 7], couple: [12, 4, 3, 3, 6], solo: [8, 2, 1, 0, 1] },
  info: { reads: 2400, excludedUsers: 4, unknownExcluded: 0 },
};

/** 막 시작한 서비스 — 판단할 대상이 아직 없다 */
export const NEW_SNAPSHOT: CoreMetricsSnapshot = {
  ...SAMPLE_SNAPSHOT,
  userCount: 1,
  bookCount: { all: 1, couple: 0, solo: 1 },
  alive: { ...SAMPLE_SNAPSHOT.alive, all: 1, couple: 0, solo: 1 },
  activation: { all: none, couple: none, solo: none },
  retention: { all: none, couple: none, solo: none },
  connection: { count: 0, of: 1 },
  coViewing: none,
  rhythm: { all: [0, 0, 0, 0, 0], couple: [0, 0, 0, 0, 0], solo: [0, 0, 0, 0, 0] },
  info: { reads: 3, excludedUsers: 0, unknownExcluded: 0 },
};

const VALUES = [
  14, 14, 15, 15, 16, 15, 15, 17, 17, 16, 18, 18, 19, 18, 18, 19, 20, 20, 21, 21, 20, 19, 20, 20,
  21, 22, 22, 23, 23, 24,
];

/** 6월 한 달, 매일 */
export const SAMPLE_TREND: AliveTrendPoint[] = VALUES.map((alive, i) => ({
  date: `2026-06-${String(i + 1).padStart(2, '0')}`,
  alive,
}));

export const SAMPLE_GA: GaReport = {
  from: '2026-06-24',
  to: '2026-06-30',
  timeZone: 'Asia/Seoul',
  activeUsers: { current: 52, previous: 47 },
  steps: [
    { step: 'sign_up', users: { current: 12, previous: 9 } },
    { step: 'couple_created', users: { current: 8, previous: 7 } },
    { step: 'couple_joined', users: { current: 3, previous: 4 } },
  ],
  features: [
    { feature: 'entry_add', users: { current: 31, previous: 28 }, events: 214 },
    { feature: 'assistant_chat', users: { current: 19, previous: 12 }, events: 96 },
    { feature: 'calendar_view', users: { current: 11, previous: 14 }, events: 35 },
    { feature: 'budget', users: { current: 6, previous: 8 }, events: 17 },
    { feature: 'nudge', users: { current: 2, previous: 1 }, events: 3 },
  ],
  pages: [
    { path: '/inner/cashbook', users: { current: 49, previous: 45 } },
    { path: '/inner/cashbook/history', users: { current: 33, previous: 31 } },
    { path: '/inner/cashbook/cashflow', users: { current: 14, previous: 17 } },
    { path: '/settings/a-page-with-a-long-path', users: { current: 5, previous: 6 } },
  ],
};
