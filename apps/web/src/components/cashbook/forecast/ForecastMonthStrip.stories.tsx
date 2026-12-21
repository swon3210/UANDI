import type { Meta, StoryObj } from '@storybook/react';
import { ForecastMonthStrip } from './ForecastMonthStrip';
import { makeForecast } from './ForecastSummaryCard.stories';

const meta: Meta<typeof ForecastMonthStrip> = {
  title: 'Cashbook/Forecast/MonthStrip',
  component: ForecastMonthStrip,
  decorators: [
    (Story) => (
      <div className="max-w-md overflow-hidden p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ForecastMonthStrip>;

const from = (f: ReturnType<typeof makeForecast>) => ({
  months: f.months,
  mode: f.mode,
  variableBasis: f.variableBasis,
});

/** 변동 지출 = 예산 */
export const Budget: Story = { args: from(makeForecast()) };

/** 변동 지출 = 최근 3개월 평균 */
export const Average: Story = {
  args: from(
    makeForecast({
      variable: {
        basis: 'average',
        spentThisMonth: 900_000,
        byMonth: {
          '2026-12': 1_350_000,
          '2027-01': 1_350_000,
          '2027-02': 1_350_000,
          '2027-03': 1_350_000,
        },
      },
    })
  ),
};

/** 예산도 과거 내역도 없다 */
export const NoVariable: Story = {
  args: from(makeForecast({ variable: { basis: 'none', byMonth: {}, spentThisMonth: 0 } })),
};

/** 잔액 없이 — 월말 변화 */
export const Delta: Story = { args: from(makeForecast({ anchor: null })) };
