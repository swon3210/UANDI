import type { Meta, StoryObj } from '@storybook/react';
import { AssistantWelcome } from './AssistantWelcome';

const meta: Meta<typeof AssistantWelcome> = {
  title: 'Cashbook/Assistant/AssistantWelcome',
  component: AssistantWelcome,
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: { onSelectSuggestion: (key) => console.log('suggestion', key) },
};
export default meta;

type Story = StoryObj<typeof AssistantWelcome>;

export const Default: Story = {};

export const Disabled: Story = { args: { disabled: true } };

export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div className="w-[300px]">
        <Story />
      </div>
    ),
  ],
};
