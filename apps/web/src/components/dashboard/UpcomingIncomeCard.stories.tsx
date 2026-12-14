import type { Meta, StoryObj } from '@storybook/react';
import { UpcomingIncomeCard, type UpcomingIncomeItem } from './UpcomingIncomeCard';

const item = (overrides: Partial<UpcomingIncomeItem> & { id: string }): UpcomingIncomeItem => ({
  category: '정기급여',
  date: new Date('2026-12-25T12:00:00'),
  amount: 3000000,
  icon: 'briefcase',
  color: '#4CAF86',
  ...overrides,
});

const meta: Meta<typeof UpcomingIncomeCard> = {
  title: 'Dashboard/UpcomingIncomeCard',
  component: UpcomingIncomeCard,
  parameters: { layout: 'padded' },
  args: { cashflowHref: '/inner/cashbook/cashflow' },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-md">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof UpcomingIncomeCard>;

/** 월급 한 건 — 가장 흔한 모습 */
export const Default: Story = {
  args: { items: [item({ id: 'salary' })] },
};

/** 두 사람 월급 + 용돈. 발생일 순으로 정렬된다 */
export const Multiple: Story = {
  args: {
    items: [
      item({ id: 'allowance', category: '용돈', amount: 200000, date: new Date('2026-12-28') }),
      item({ id: 'salary-a', category: '정기급여' }),
      item({
        id: 'salary-b',
        category: '짝꿍 급여',
        amount: 2800000,
        date: new Date('2026-12-20'),
      }),
    ],
  },
};

/** 3건을 넘으면 앞 3건만 보이고 "외 N건" */
export const MoreThanLimit: Story = {
  args: {
    items: [
      item({ id: '1', category: '정기급여', date: new Date('2026-12-20') }),
      item({ id: '2', category: '짝꿍 급여', date: new Date('2026-12-21'), amount: 2800000 }),
      item({ id: '3', category: '임대 수입', date: new Date('2026-12-25'), amount: 600000 }),
      item({ id: '4', category: '용돈', date: new Date('2026-12-28'), amount: 200000 }),
      item({ id: '5', category: '이자', date: new Date('2026-12-31'), amount: 12000 }),
    ],
  },
};

/** 긴 카테고리 이름은 말줄임, 아이콘·색이 없으면 중립색 */
export const LongNameNoIcon: Story = {
  args: {
    items: [
      item({
        id: 'long',
        category: '프리랜서 외주 정산금 (분기별 세금계산서 발행분 포함)',
        amount: 123456789,
        icon: undefined,
        color: undefined,
      }),
    ],
  },
};

/** 예정 항목이 없으면 아무것도 그리지 않는다 */
export const Empty: Story = {
  args: { items: [] },
};
