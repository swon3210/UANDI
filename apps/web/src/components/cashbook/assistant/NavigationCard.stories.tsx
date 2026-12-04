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

/** 데이터로 답한 뒤: "식비 예산 얼마야?" → 예산 화면 */
export const DetailsBudget: Story = {
  args: { variant: 'details', pageLabel: '예산', details: ['지출'] },
};

/** 데이터로 답한 뒤: "이번 달 식비 얼마 썼어?" → 같은 조건의 내역 */
export const DetailsHistory: Story = {
  args: { variant: 'details', pageLabel: '내역', details: ['2026년 12월', '지출', '식비'] },
};

/** 데이터로 답한 뒤: "고정 지출 뭐 있어?" → 현금흐름(조건 없음) */
export const DetailsNoFilters: Story = {
  args: { variant: 'details', pageLabel: '현금흐름' },
};

/** 긴 카테고리 이름 */
export const DetailsLongCategory: Story = {
  args: {
    variant: 'details',
    pageLabel: '내역',
    details: ['2026. 9. 1. ~ 2026. 12. 4.', '지출', '주택담보대출 이자(국민은행 고정금리)'],
  },
};
