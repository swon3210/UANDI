import type { Meta, StoryObj } from '@storybook/react';
import { Sheet } from '@uandi/ui';
import { ForecastBalanceForm } from './ForecastBalanceForm';

const meta: Meta<typeof ForecastBalanceForm> = {
  title: 'Cashbook/Forecast/BalanceForm',
  component: ForecastBalanceForm,
  parameters: { layout: 'fullscreen' },
  args: { onSubmit: () => {} },
  decorators: [
    (Story) => (
      <Sheet open>
        <Story />
      </Sheet>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ForecastBalanceForm>;

/** 처음 넣는다 */
export const First: Story = {};

/** 이미 기준점이 있다 — 지금 계산된 오늘 잔액이 채워져 있다 */
export const Prefilled: Story = { args: { initialAmount: 1_731_000 } };
