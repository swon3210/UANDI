import type { Meta, StoryObj } from '@storybook/react';
import { BudgetProposalCard } from './BudgetProposalCard';

const meta: Meta<typeof BudgetProposalCard> = {
  title: 'Cashbook/Assistant/BudgetProposalCard',
  component: BudgetProposalCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    categoryName: '식비',
    icon: 'bowl_food',
    color: '#E8837A',
    year: 2026,
    amount: { kind: 'monthly', value: 500000 },
    previousMonthly: null,
    status: 'pending',
    onConfirm: () => console.log('confirm'),
    onCancel: () => console.log('cancel'),
  },
};
export default meta;

type Story = StoryObj<typeof BudgetProposalCard>;

/** "식비 예산 한 달에 50만원으로 해줘" — 아직 정한 예산이 없다 */
export const MonthlyNew: Story = {};

/** 이미 정한 예산을 바꾸는 경우 */
export const MonthlyReplacing: Story = { args: { previousMonthly: 400000 } };

/** "여행은 1년에 300만원" — 연간 총액으로 말한 경우 */
export const Annual: Story = {
  args: {
    categoryName: '여행',
    icon: 'airplane',
    color: '#5C9CE6',
    amount: { kind: 'annual', value: 3000000 },
  },
};

/** 예산을 하나씩 정하는 중 — 진행 상황을 보여 준다 */
export const WithProgress: Story = { args: { progress: { done: 3, total: 12 } } };

export const LastOne: Story = { args: { progress: { done: 11, total: 12 } } };

/** 예산 0원 */
export const Zero: Story = {
  args: { amount: { kind: 'monthly', value: 0 }, previousMonthly: 200000 },
};

export const Running: Story = { args: { status: 'running' } };

export const Done: Story = { args: { status: 'done', progress: { done: 4, total: 12 } } };

export const Dismissed: Story = { args: { status: 'dismissed' } };

export const Failed: Story = { args: { status: 'failed' } };

export const LargeAmountLongName: Story = {
  args: {
    categoryName: '아주 긴 이름을 가진 카테고리 이름입니다',
    amount: { kind: 'monthly', value: 999999999 },
    previousMonthly: 123456789,
  },
};

/** "식비 예산 없애줘" */
export const Delete: Story = { args: { mode: 'delete', previousMonthly: 500000 } };

export const DeleteRunning: Story = {
  args: { mode: 'delete', previousMonthly: 500000, status: 'running' },
};

export const DeleteDone: Story = {
  args: { mode: 'delete', previousMonthly: 500000, status: 'done' },
};

export const DeleteFailed: Story = {
  args: { mode: 'delete', previousMonthly: 500000, status: 'failed' },
};
