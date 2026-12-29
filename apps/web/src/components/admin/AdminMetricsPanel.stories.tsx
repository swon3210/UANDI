import type { Meta, StoryObj } from '@storybook/react';
import { AdminMetricsPanel } from './AdminMetricsPanel';
import { NEW_SNAPSHOT, SAMPLE_GA, SAMPLE_SNAPSHOT, SAMPLE_TREND } from './admin-metrics-fixtures';

const meta: Meta<typeof AdminMetricsPanel> = {
  title: 'Admin/AdminMetricsPanel',
  component: AdminMetricsPanel,
  args: {
    latest: SAMPLE_SNAPSHOT,
    trend: SAMPLE_TREND,
    today: '2026-07-01',
    isMeasuring: false,
    ga: { status: 'ready', report: SAMPLE_GA },
    onMeasure: () => {},
    onRetryGa: () => {},
  },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-6xl p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AdminMetricsPanel>;

export const Default: Story = {};

/** 배포 직후 — 한 번도 재지 않았다 */
export const Empty: Story = { args: { latest: null, trend: [] } };

/** 첫날 — 추이도, 판단할 대상도 아직 없고 GA도 연결 전 */
export const FirstDay: Story = {
  args: {
    latest: NEW_SNAPSHOT,
    trend: [{ date: NEW_SNAPSHOT.date, alive: 1 }],
    ga: { status: 'not_configured' },
  },
};

/** 자동 측정이 멈췄고, 제외할 이메일을 잘못 적었다 */
export const Warnings: Story = {
  args: {
    today: '2026-07-06',
    latest: { ...SAMPLE_SNAPSHOT, info: { ...SAMPLE_SNAPSHOT.info, unknownExcluded: 1 } },
  },
};

export const Measuring: Story = { args: { isMeasuring: true, ga: { status: 'loading' } } };

export const GaError: Story = {
  args: { ga: { status: 'error', message: 'GA4 속성에 서비스 계정을 뷰어로 추가해 주세요' } },
};

/** `feature` 맞춤 정의가 아직 없고, GA 시간대가 서울이 아니다 */
export const GaFeatureNotRegistered: Story = {
  args: {
    ga: {
      status: 'ready',
      report: { ...SAMPLE_GA, features: null, pages: [], timeZone: 'America/Los_Angeles' },
    },
  },
};
