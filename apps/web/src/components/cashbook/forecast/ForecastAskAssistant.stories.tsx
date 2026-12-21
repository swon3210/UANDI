import type { Meta, StoryObj } from '@storybook/react';
import { ForecastAskAssistant } from './ForecastAskAssistant';

const meta: Meta<typeof ForecastAskAssistant> = {
  title: 'Cashbook/Forecast/ForecastAskAssistant',
  component: ForecastAskAssistant,
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
  args: { onClick: () => {} },
};
export default meta;

type Story = StoryObj<typeof ForecastAskAssistant>;

/** 다가오는 돈 아래 — 누르면 말랑이 대화로 간다 */
export const Default: Story = {};
