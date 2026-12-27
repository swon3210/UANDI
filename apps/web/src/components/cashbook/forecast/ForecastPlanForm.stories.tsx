import type { Meta, StoryObj } from '@storybook/react';
import { Sheet } from '@uandi/ui';
import { ForecastPlanForm, type PlanFormCategory } from './ForecastPlanForm';
import { TODAY } from './ForecastSummaryCard.stories';

const categories: PlanFormCategory[] = [
  { name: '여행', group: 'expense' },
  { name: '주거', group: 'expense' },
  { name: '경조사', group: 'expense' },
  { name: '상여', group: 'income' },
  { name: '기타 수입', group: 'income' },
];

const meta: Meta<typeof ForecastPlanForm> = {
  title: 'Cashbook/Forecast/PlanForm',
  component: ForecastPlanForm,
  parameters: { layout: 'fullscreen' },
  args: {
    categories,
    today: TODAY,
    horizonLast: new Date(2027, 11, 20),
    initial: {
      type: 'expense',
      name: '제주 여행',
      amount: 1_500_000,
      date: new Date(2027, 0, 15, 12),
      category: '여행',
    },
    onSubmit: () => {},
    onDelete: () => {},
  },
  decorators: [
    (Story) => (
      <Sheet open>
        <Story />
      </Sheet>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ForecastPlanForm>;

/** 수정 — 저장·삭제 */
export const Edit: Story = {};

/** 그 종류의 카테고리가 없다 */
export const NoCategory: Story = {
  args: { categories: categories.filter((c) => c.group === 'income') },
};
