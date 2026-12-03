import type { Meta, StoryObj } from '@storybook/react';
import { NavigationCard } from './NavigationCard';

const meta: Meta<typeof NavigationCard> = {
  title: 'Cashbook/Assistant/NavigationCard',
  component: NavigationCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: { onGo: () => console.log('go') },
};
export default meta;

type Story = StoryObj<typeof NavigationCard>;

/** "이번 달 식비 내역 보여줘" */
export const HistoryWithFilters: Story = {
  args: { pageLabel: '내역', details: ['2026년 12월', '지출', '식비'] },
};

/** 조건 없는 페이지 */
export const NoDetails: Story = { args: { pageLabel: '카테고리' } };

export const DateRange: Story = {
  args: { pageLabel: '내역', details: ['2026. 1. 1. ~ 2026. 12. 31.', '수입'] },
};

export const ManyDetails: Story = {
  args: {
    pageLabel: '카테고리 AI 분석',
    details: ['2026년 11월', '지출', '변동', '식비', '교통', '여행', '소비', '평소와 비교'],
  },
};
