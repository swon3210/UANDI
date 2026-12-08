import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { HistoryViewToggle, type HistoryView } from './HistoryViewToggle';

const meta: Meta<typeof HistoryViewToggle> = {
  title: 'Cashbook/Calendar/HistoryViewToggle',
  component: HistoryViewToggle,
  args: { onChange: () => {} },
};

export default meta;
type Story = StoryObj<typeof HistoryViewToggle>;

export const List: Story = { args: { value: 'list' } };
export const Calendar: Story = { args: { value: 'calendar' } };

export const Interactive: Story = {
  args: { value: 'list' },
  render: function Render(args) {
    const [view, setView] = useState<HistoryView>(args.value);
    return <HistoryViewToggle value={view} onChange={setView} />;
  },
};
