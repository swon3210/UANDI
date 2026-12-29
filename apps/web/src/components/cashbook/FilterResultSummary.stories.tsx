import type { Meta, StoryObj } from '@storybook/react';
import { FilterResultSummary } from './FilterResultSummary';

const meta: Meta<typeof FilterResultSummary> = {
  title: 'Cashbook/FilterResultSummary',
  component: FilterResultSummary,
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <div className="w-[328px]">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof FilterResultSummary>;

export const ExpenseOnly: Story = { args: { count: 5, income: 0, expense: 45_000 } };

export const SavingOnly: Story = { args: { count: 2, income: 0, expense: 0, saving: 1_500_000 } };

export const ExpenseAndSaving: Story = {
  args: { count: 12, income: 0, expense: 2_500_000, saving: 1_500_000 },
};

/** 세 합계가 모두 있고 금액이 클 때 — 넘치지 않고 줄을 바꾼다 */
export const AllLarge: Story = {
  args: { count: 128, income: 54_000_000, expense: 32_500_000, saving: 15_000_000 },
};

/** 결과가 0건 */
export const NoResult: Story = { args: { count: 0, income: 0, expense: 0 } };
