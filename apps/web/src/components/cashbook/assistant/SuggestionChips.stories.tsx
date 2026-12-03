import type { Meta, StoryObj } from '@storybook/react';
import { CalendarDays, Camera, Paperclip, PencilLine, PiggyBank } from 'lucide-react';
import { SuggestionChips } from './SuggestionChips';

const meta: Meta<typeof SuggestionChips> = {
  title: 'Cashbook/Assistant/SuggestionChips',
  component: SuggestionChips,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    label: '이렇게 시작해 보세요',
    onSelect: (key: string) => console.log('select', key),
  },
};
export default meta;

type Story = StoryObj<typeof SuggestionChips>;

const CHIPS = [
  { key: 'addEntry', label: '오늘 쓴 돈 적기', icon: <PencilLine aria-hidden /> },
  { key: 'attachPhoto', label: '사진·캡처로 내역 남기기', icon: <Camera aria-hidden /> },
  { key: 'attachFile', label: '카드·계좌 내역 올리기', icon: <Paperclip aria-hidden /> },
  { key: 'viewThisMonth', label: '이번 달 내역 보기', icon: <CalendarDays aria-hidden /> },
  { key: 'setBudget', label: '예산 정하기', icon: <PiggyBank aria-hidden /> },
];

export const Default: Story = { args: { chips: CHIPS } };

export const WithoutIcons: Story = {
  args: { chips: CHIPS.map(({ key, label }) => ({ key, label })) },
};

/** 말랑이가 답하는 동안에는 누를 수 없다 */
export const Disabled: Story = { args: { chips: CHIPS, disabled: true } };

/** 좁은 화면 — 줄바꿈 */
export const Narrow: Story = {
  args: { chips: CHIPS },
  decorators: [
    (Story) => (
      <div className="w-[260px]">
        <Story />
      </div>
    ),
  ],
};
