import type { Meta, StoryObj } from '@storybook/react';
import { ActionCard } from './ActionCard';

const meta: Meta<typeof ActionCard> = {
  title: 'Cashbook/Assistant/ActionCard',
  component: ActionCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    testId: 'action-card',
    title: '카테고리를 추가할까요?',
    doneTitle: '카테고리를 추가했어요',
    confirmLabel: '추가하기',
    onConfirm: () => console.log('confirm'),
    onCancel: () => console.log('cancel'),
    children: <p className="text-sm text-muted-foreground">카드 본문이 들어가는 자리</p>,
  },
};
export default meta;

type Story = StoryObj<typeof ActionCard>;

/** 확인을 기다리는 중 */
export const Pending: Story = { args: { status: 'pending' } };

export const PendingWithMeta: Story = { args: { status: 'pending', meta: '12건' } };

export const ConfirmDisabled: Story = { args: { status: 'pending', confirmDisabled: true } };

/** 실행 중 — 버튼이 잠긴다 */
export const Running: Story = { args: { status: 'running' } };

/** 완료 — 버튼이 사라지고 결과만 남는다 */
export const Done: Story = { args: { status: 'done' } };

/** 취소함 */
export const Dismissed: Story = { args: { status: 'dismissed' } };

/** 실패 — 사유가 있으면 그 문장을 보여 주고 다시 시도할 수 있다 */
export const FailedWithReason: Story = {
  args: { status: 'failed', errorMessage: '같은 이름의 카테고리가 이미 있어요' },
};

export const FailedGeneric: Story = { args: { status: 'failed' } };
