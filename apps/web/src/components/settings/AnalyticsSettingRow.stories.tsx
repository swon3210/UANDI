import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { AnalyticsSettingRow } from './AnalyticsSettingRow';

const meta: Meta<typeof AnalyticsSettingRow> = {
  title: 'Settings/AnalyticsSettingRow',
  component: AnalyticsSettingRow,
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-md">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AnalyticsSettingRow>;

function Interactive({ initial }: { initial: boolean }) {
  const [checked, setChecked] = useState(initial);
  return <AnalyticsSettingRow checked={checked} onChange={setChecked} />;
}

export const Off: Story = { render: () => <Interactive initial={false} /> };

export const On: Story = { render: () => <Interactive initial /> };

export const English: Story = {
  render: () => <Interactive initial />,
  globals: { locale: 'en' },
};
