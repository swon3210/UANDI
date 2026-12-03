import type { Meta, StoryObj } from '@storybook/react';
import { AttachGuide } from './AttachGuide';

const meta: Meta<typeof AttachGuide> = {
  title: 'Cashbook/Assistant/AttachGuide',
  component: AttachGuide,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    limits: { files: 10, pdfs: 3, pages: 20 },
    onAttach: () => console.log('attach'),
  },
};
export default meta;

type Story = StoryObj<typeof AttachGuide>;

/** 방법 세 가지 + 안심 문구 + 상한 + 파일 선택 버튼 */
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
