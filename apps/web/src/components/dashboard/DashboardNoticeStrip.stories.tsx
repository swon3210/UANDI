import type { Meta, StoryObj } from '@storybook/react';
import { BellRing, Target, UserPlus } from 'lucide-react';
import { DashboardNoticeStrip } from './DashboardNoticeStrip';

const meta: Meta<typeof DashboardNoticeStrip> = {
  title: 'Dashboard/DashboardNoticeStrip',
  component: DashboardNoticeStrip,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          '대시보드 상단 알림 한 줄. 받은 입력 요청 → 예산 권유 → 짝꿍 초대 순으로 가장 급한 한 건만 보여 주고, 누르면 시트에서 카드 전체를 본다.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="w-[360px]">
        <Story />
      </div>
    ),
  ],
  args: { onClick: () => {} },
};

export default meta;
type Story = StoryObj<typeof DashboardNoticeStrip>;

export const Single: Story = {
  args: { icon: <Target size={16} />, title: '올해 예산 세우기' },
};

export const WithMore: Story = {
  args: { icon: <BellRing size={16} />, title: '세진님이 콕 찔렀어요 🐹', moreLabel: '외 1건' },
};

export const Invite: Story = {
  args: { icon: <UserPlus size={16} />, title: '짝꿍을 초대해요' },
};

export const LongTitle: Story = {
  args: {
    icon: <BellRing size={16} />,
    title: '이름이아주아주아주긴짝꿍닉네임입니다님이 콕 찔렀어요 🐹',
    moreLabel: '외 1건',
  },
};
