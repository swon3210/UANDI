import type { Meta, StoryObj } from '@storybook/react';
import { MallangAvatar } from './MallangAvatar';
import type { MallangMood } from './assistant-types';

const meta: Meta<typeof MallangAvatar> = {
  title: 'Cashbook/Assistant/MallangAvatar',
  component: MallangAvatar,
  parameters: { layout: 'centered' },
};
export default meta;

type Story = StoryObj<typeof MallangAvatar>;

const MOODS: MallangMood[] = ['hello', 'thinking', 'ok', 'sorry', 'congrats', 'curious'];

export const Default: Story = { args: { mood: 'hello' } };

/** 표정 6종 — 인사·생각 중·완료·거절/실패·축하·되묻기 */
export const AllMoods: Story = {
  render: () => (
    <div className="flex flex-wrap items-end gap-4">
      {MOODS.map((mood) => (
        <figure key={mood} className="flex flex-col items-center gap-1">
          <MallangAvatar mood={mood} size={56} />
          <figcaption className="text-xs text-muted-foreground">{mood}</figcaption>
        </figure>
      ))}
    </div>
  ),
};

/** 첫 화면 인사에 쓰는 큰 크기 */
export const Large: Story = { args: { mood: 'hello', size: 88 } };
