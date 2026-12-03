import type { Meta, StoryObj } from '@storybook/react';
import { AttachHint } from './AttachHint';

const meta: Meta<typeof AttachHint> = {
  title: 'Cashbook/Assistant/AttachHint',
  component: AttachHint,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: { onAttach: () => console.log('attach'), onShowGuide: () => console.log('guide') },
};
export default meta;

type Story = StoryObj<typeof AttachHint>;

/** 직접 적은 내역이 세 건이 된 답 아래에 한 번 붙는다 */
export const Default: Story = {};

/** 말랑이가 답하는 동안에는 버튼을 막는다 */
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
