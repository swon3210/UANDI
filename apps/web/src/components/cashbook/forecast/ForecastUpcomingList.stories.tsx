import type { Meta, StoryObj } from '@storybook/react';
import { ForecastUpcomingList } from './ForecastUpcomingList';
import { makeForecast, withIcons } from './ForecastSummaryCard.stories';

const meta: Meta<typeof ForecastUpcomingList> = {
  title: 'Cashbook/Forecast/UpcomingList',
  component: ForecastUpcomingList,
  args: { onPlanClick: () => {}, onAddPlan: () => {} },
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ForecastUpcomingList>;

/** 정기 · 계획 · 미리 적은 내역이 날짜별로 묶인다. 계획 행만 누를 수 있다 */
export const Default: Story = { args: { items: withIcons(makeForecast().items) } };

export const Empty: Story = { args: { items: [] } };

/** 긴 이름은 한 줄로 자른다 */
export const LongLabel: Story = {
  args: {
    items: withIcons(makeForecast().items).map((it, i) =>
      i === 0
        ? {
            ...it,
            label: '아주 긴 계획 이름이 들어가면 한 줄에서 잘리고 금액과 배지는 그대로 보여요',
          }
        : it
    ),
  },
};
