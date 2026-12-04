import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { NudgeProposalCard } from './NudgeProposalCard';
import type { ProposalStatus } from './assistant-types';

function Interactive(props: ComponentProps<typeof NudgeProposalCard>) {
  const [status, setStatus] = useState<ProposalStatus>(props.status);
  return (
    <NudgeProposalCard
      {...props}
      status={status}
      onConfirm={() => {
        setStatus('running');
        setTimeout(() => setStatus('done'), 800);
      }}
      onCancel={() => setStatus('dismissed')}
    />
  );
}

const meta: Meta<typeof NudgeProposalCard> = {
  title: 'Cashbook/Assistant/NudgeProposalCard',
  component: NudgeProposalCard,
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
  render: (args) => <Interactive {...args} />,
  args: {
    partnerName: '현우',
    message: '그저께 네일 받은 거 내역에 넣어줘',
    status: 'pending',
    onConfirm: () => {},
    onCancel: () => {},
  },
};
export default meta;

type Story = StoryObj<typeof NudgeProposalCard>;

/** "그저께 네일 받은 거 넣어달라고 짝꿍한테 말해줘" — 누르면 보내는 중 → 보냄 */
export const Default: Story = {};

/** 30분 안에 보낸 적이 있으면 버튼을 막고 남은 시간을 알려 준다 */
export const Cooldown: Story = {
  args: { message: '카드값 기록 부탁해', cooldownMinutes: 20 },
};

/** 보낸 뒤 */
export const Done: Story = {
  args: { status: 'done' },
};

/** 취소한 뒤 */
export const Dismissed: Story = {
  args: { status: 'dismissed' },
};

/** 보내지 못했을 때(다시 시도) */
export const Failed: Story = {
  args: { status: 'failed' },
};

/** 짝꿍 이름을 모를 때, 긴 문구 */
export const NoNameLongMessage: Story = {
  args: {
    partnerName: undefined,
    message:
      '이번 주에 같이 장 본 거랑 주말에 외식한 거, 그리고 지난달 관리비까지 한 번에 가계부에 정리해 줄 수 있어?',
  },
};
