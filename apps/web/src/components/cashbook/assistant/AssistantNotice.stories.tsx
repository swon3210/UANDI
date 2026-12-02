import type { Meta, StoryObj } from '@storybook/react';
import { AssistantNotice } from './AssistantNotice';

const meta: Meta<typeof AssistantNotice> = {
  title: 'Cashbook/Assistant/AssistantNotice',
  component: AssistantNotice,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: { onManualEntry: () => console.log('manual entry') },
};
export default meta;

type Story = StoryObj<typeof AssistantNotice>;

/** 오늘 AI 사용 한도를 다 썼다 — 직접 입력은 계속 할 수 있다 */
export const RateLimited: Story = { args: { variant: 'rateLimited' } };

/** 일시 오류 — 다시 시도할 수 있다 */
export const Failed: Story = {
  args: { variant: 'failed', onRetry: () => console.log('retry') },
};

export const FailedWithoutRetry: Story = { args: { variant: 'failed' } };
