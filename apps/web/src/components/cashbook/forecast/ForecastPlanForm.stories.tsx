import type { Meta, StoryObj } from '@storybook/react';
import { Sheet } from '@uandi/ui';
import { ForecastPlanForm, type PlanFormCategory } from './ForecastPlanForm';
import { TODAY } from './ForecastSummaryCard.stories';

const categories: PlanFormCategory[] = [
  { name: '여행', group: 'expense' },
  { name: '주거', group: 'expense' },
  { name: '경조사', group: 'expense' },
  { name: '상여', group: 'income' },
  { name: '기타 수입', group: 'income' },
];

const meta: Meta<typeof ForecastPlanForm> = {
  title: 'Cashbook/Forecast/PlanForm',
  component: ForecastPlanForm,
  parameters: { layout: 'fullscreen' },
  args: {
    categories,
    today: TODAY,
    horizonLast: new Date(2027, 2, 20),
    onSubmit: () => {},
  },
  decorators: [
    (Story) => (
      <Sheet open>
        <Story />
      </Sheet>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ForecastPlanForm>;

/** 추가 — 지출, 첫 카테고리가 기본값 */
export const Add: Story = {};

/** 수정 — 삭제 버튼이 생긴다 */
export const Edit: Story = {
  args: {
    initial: {
      type: 'expense',
      name: '제주 여행',
      amount: 1_500_000,
      date: new Date(2027, 0, 15, 12),
      category: '여행',
    },
    onDelete: () => {},
  },
};

/** 3개월 뒤 날짜 — 예상에 아직 반영되지 않는다는 안내 */
export const OutOfRange: Story = {
  args: {
    initial: {
      type: 'income',
      name: '연말정산 환급',
      amount: 480_000,
      date: new Date(2027, 4, 20, 12),
      category: '기타 수입',
    },
    onDelete: () => {},
  },
};

/** 그 종류의 카테고리가 없다 */
export const NoCategory: Story = {
  args: { categories: categories.filter((c) => c.group === 'income') },
};
