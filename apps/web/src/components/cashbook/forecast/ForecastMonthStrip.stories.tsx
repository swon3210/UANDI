import type { Meta, StoryObj } from '@storybook/react';
import { ForecastMonthStrip } from './ForecastMonthStrip';
import { makeForecast, monthlyAmounts } from './ForecastSummaryCard.stories';

const meta: Meta<typeof ForecastMonthStrip> = {
  title: 'Cashbook/Forecast/MonthStrip',
  component: ForecastMonthStrip,
  args: { selectedKey: '2027-03-20', onSelect: () => {} },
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
});

/** 변동 지출 = 예산 */
export const Budget: Story = { args: from(makeForecast()) };

/** 1월 카드를 골랐다 */
export const Selected: Story = {
  args: { ...from(makeForecast()), selectedKey: '2027-01-31' },
};

/** 이번 달 예산을 다 써서 이번 달만 최근 3개월 평균으로 잡는다 */
export const OverspentThisMonth: Story = {
  args: from(
    makeForecast({
      variable: {
        basis: 'budget',
        spentThisMonth: 1_900_000,
        monthlyAverage: 1_750_000,
        byMonth: monthlyAmounts(1_600_000),
      },
    })
  ),
};

/** 변동 지출 = 최근 3개월 평균 */
export const Average: Story = {
  args: from(
    makeForecast({
      variable: {
        basis: 'average',
        spentThisMonth: 900_000,
        byMonth: monthlyAmounts(1_350_000),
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
