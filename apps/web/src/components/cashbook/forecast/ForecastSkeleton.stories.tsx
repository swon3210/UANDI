import type { Meta, StoryObj } from '@storybook/react';
import { ForecastSkeleton } from './ForecastSkeleton';

const meta: Meta<typeof ForecastSkeleton> = {
  title: 'Cashbook/Forecast/Skeleton',
  component: ForecastSkeleton,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ForecastSkeleton>;

export const Default: Story = {};
