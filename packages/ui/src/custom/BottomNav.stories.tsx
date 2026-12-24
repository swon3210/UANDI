import type { Meta, StoryObj } from '@storybook/react';
import { LayoutDashboard, ReceiptText, TrendingUp } from 'lucide-react';
import { BottomNav, type BottomNavItem } from './BottomNav';

const items: BottomNavItem[] = [
  { id: 'dashboard', label: '대시보드', href: '#dashboard', Icon: LayoutDashboard },
  { id: 'history', label: '내역', href: '#history', Icon: ReceiptText },
  { id: 'cashflow', label: '현금흐름', href: '#cashflow', Icon: TrendingUp },
];

const meta: Meta<typeof BottomNav> = {
  title: 'Custom/BottomNav',
  component: BottomNav,
  parameters: { layout: 'fullscreen' },
  args: { items, activeId: 'dashboard', label: '가계부 화면' },
  decorators: [
    // transform을 주면 fixed가 이 상자를 기준으로 자리 잡는다
    (Story) => (
      <div className="relative mx-auto h-[240px] max-w-[390px] bg-background" data-space="inner">
        <div className="h-full" style={{ transform: 'translateZ(0)' }}>
          <Story />
        </div>
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof BottomNav>;

export const Default: Story = {};

/** 긴 문구는 한 줄로 자른다(영어 등) */
export const LongLabels: Story = {
  args: {
    items: items.map((it, i) => (i === 2 ? { ...it, label: 'Upcoming cash flow forecast' } : it)),
    activeId: 'cashflow',
  },
};

/** 320px */
export const Narrow: Story = {
  args: { activeId: 'history' },
  decorators: [
    (Story) => (
      <div className="relative h-[240px] w-[320px]" style={{ transform: 'translateZ(0)' }}>
        <Story />
      </div>
    ),
  ],
};
