import type { Meta, StoryObj } from '@storybook/react';
import { MonthlySummary } from './MonthlySummary';

const meta: Meta<typeof MonthlySummary> = {
  title: 'Cashbook/MonthlySummary',
  component: MonthlySummary,
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <div className="w-[360px]">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof MonthlySummary>;

/** 저축·투자가 없는 달 — 지금 화면 그대로 */
export const Default: Story = {
  args: { income: 5_000_000, expense: 2_500_000, balance: 2_500_000 },
};

/** 저축·투자가 있는 달 — 줄이 하나 늘고 마지막 줄 이름이 "남은 금액"이 된다 */
export const WithSaving: Story = {
  args: { income: 5_000_000, expense: 2_500_000, saving: 1_500_000, balance: 1_000_000 },
};

/** 모은 돈까지 빼면 마이너스인 달 */
export const NegativeBalance: Story = {
  args: { income: 5_000_000, expense: 2_500_000, saving: 3_000_000, balance: -500_000 },
};

export const Empty: Story = { args: { income: 0, expense: 0, balance: 0 } };
