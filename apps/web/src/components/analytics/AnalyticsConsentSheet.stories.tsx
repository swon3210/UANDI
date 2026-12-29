import type { Meta, StoryObj } from '@storybook/react';
import { Sheet } from '@uandi/ui';
import { AnalyticsConsentSheet } from './AnalyticsConsentSheet';

const meta: Meta<typeof AnalyticsConsentSheet> = {
  title: 'Analytics/AnalyticsConsentSheet',
  component: AnalyticsConsentSheet,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <Sheet open>
        <Story />
      </Sheet>
    ),
  ],
  args: {
    onAccept: () => alert('동의할게요'),
    onDecline: () => alert('동의하지 않을게요'),
    onViewPolicy: () => alert('방침 보기'),
  },
};

export default meta;
type Story = StoryObj<typeof AnalyticsConsentSheet>;

export const Default: Story = {};

export const English: Story = { globals: { locale: 'en' } };
