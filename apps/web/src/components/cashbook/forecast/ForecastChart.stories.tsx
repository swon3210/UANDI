import type { Meta, StoryObj } from '@storybook/react';
import { ForecastChart } from './ForecastChart';
import { BASE_INPUT, SHORT_INPUT, makeForecast } from './ForecastSummaryCard.stories';

const meta: Meta<typeof ForecastChart> = {
  title: 'Cashbook/Forecast/Chart',
  component: ForecastChart,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ForecastChart>;

const from = (f: ReturnType<typeof makeForecast>) => ({
  days: f.days,
  mode: f.mode,
  lowest: f.lowest,
  ariaLabel: '3월 20일에는 6,402,000원 남아요',
});

/** 월급날 오르고 고정비·생활비로 내려가는 계단 */
export const Default: Story = { args: from(makeForecast()) };

/** 0 아래로 내려간다 — 기준선과 경고 색 */
export const GoesNegative: Story = { args: from(makeForecast(SHORT_INPUT)) };

/** 잡힌 항목도 변동 지출도 없다 — 평평한 선 */
export const Flat: Story = {
  args: from(
    makeForecast({
      entries: [],
      plans: [],
      occurrences: [],
      variable: { basis: 'none', byMonth: {}, spentThisMonth: 0 },
    })
  ),
};

/** 잔액 없이 순변화 */
export const Delta: Story = {
  args: from(makeForecast({ anchor: null, occurrences: BASE_INPUT.occurrences })),
};
