import type { Meta, StoryObj } from '@storybook/react';
import { AssistantFab } from './AssistantFab';

const meta: Meta<typeof AssistantFab> = {
  title: 'Cashbook/Assistant/AssistantFab',
  component: AssistantFab,
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof AssistantFab>;

/** 가계부 화면 우하단에 떠 있는 모습 */
export const Default: Story = {
  render: () => (
    <div className="relative min-h-[420px] bg-background">
      <div className="space-y-3 p-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-14 rounded-xl border border-border bg-card" />
        ))}
      </div>
      <AssistantFab />
    </div>
  ),
};

/** 현금흐름 화면 — 문구로 계획을 말하는 곳임을 알린다 */
export const PlanLabel: Story = {
  render: () => (
    <div className="relative min-h-[320px] w-[320px] bg-background">
      <AssistantFab label="말랑이에게 계획 말하기" />
    </div>
  ),
};

/** 스크롤 중 — 문구를 접고 얼굴만 남긴다 */
export const Collapsed: Story = {
  render: () => (
    <div className="relative min-h-[320px] w-[320px] bg-background">
      <AssistantFab label="말랑이에게 계획 말하기" collapsed />
    </div>
  ),
};

/** 화면 흐름 안에 놓는 모형(튜토리얼) — 고정 위치를 풀고 누를 수 없게 한다 */
export const InlinePreview: Story = {
  render: () => (
    <div className="flex min-h-[160px] items-center justify-center bg-background">
      <AssistantFab className="pointer-events-none static" tabIndex={-1} aria-hidden />
    </div>
  ),
};

/** 좁은 화면(320px)에서도 한 줄로 들어간다 */
export const NarrowScreen: Story = {
  render: () => (
    <div className="relative min-h-[320px] w-[320px] bg-background">
      <AssistantFab />
    </div>
  ),
};
