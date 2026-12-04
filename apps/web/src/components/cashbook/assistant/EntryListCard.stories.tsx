import type { Meta, StoryObj } from '@storybook/react';
import { EntryListCard } from './EntryListCard';
import type { EntryListRow } from './assistant-types';
import type { CategoryVisualSource } from './category-visual';

const CATEGORIES: CategoryVisualSource[] = [
  { name: '식비', group: 'expense', icon: 'bowl_food', color: '#E8837A' },
  { name: '교통', group: 'expense', icon: 'bus', color: '#5C9CE6' },
  { name: '구독', group: 'expense', icon: 'tv', color: '#9B7FD4' },
  { name: '정기급여', group: 'income', icon: 'wallet', color: '#4CAF86' },
];

const PARTNER: EntryListRow[] = [
  {
    type: 'expense',
    amount: 12300,
    category: '교통',
    description: '카카오택시',
    date: '2026-11-27',
    authorName: '현우',
  },
  {
    type: 'expense',
    amount: 3000,
    category: '교통',
    description: '카카오택시',
    date: '2026-11-27',
    authorName: '현우',
  },
  {
    type: 'expense',
    amount: 2500,
    category: '구독',
    description: 'Apple 구독',
    date: '2026-11-24',
    authorName: '현우',
  },
  {
    type: 'expense',
    amount: 275009,
    category: '식비',
    description: '신용이자',
    date: '2026-11-23',
    authorName: '현우',
  },
  {
    type: 'expense',
    amount: 2500,
    category: '구독',
    description: 'Apple 구독',
    date: '2026-11-19',
    authorName: '현우',
  },
];

const meta: Meta<typeof EntryListCard> = {
  title: 'Cashbook/Assistant/EntryListCard',
  component: EntryListCard,
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
  args: { categories: CATEGORIES },
};
export default meta;

type Story = StoryObj<typeof EntryListCard>;

/** "최근 상대방 내역 알려줘" — 상대방이 적은 5건 */
export const Partner: Story = {
  args: { entries: PARTNER, matchedCount: 5 },
};

/** 조건에 맞는 게 더 많으면 앞의 몇 건만 보여 주고 나머지 건수를 붙인다 */
export const More: Story = {
  args: { entries: PARTNER.slice(0, 3), matchedCount: 14 },
};

/** 수입·지출이 섞이고 작성자가 둘 다인 경우 */
export const Mixed: Story = {
  args: {
    entries: [
      {
        type: 'income',
        amount: 3500000,
        category: '정기급여',
        description: '월급',
        date: '2026-11-25',
        authorName: '나',
      },
      { ...PARTNER[0] },
    ],
    matchedCount: 2,
  },
};

/** 메모 없는 내역, 긴 내용(한 줄에서 자른다) */
export const LongAndEmpty: Story = {
  args: {
    entries: [
      {
        type: 'expense',
        amount: 89000,
        category: '식비',
        description: '을지로 노가리골목 호프집에서 회사 동기들이랑 2차까지 간 날',
        date: '2026-12-02',
      },
      { type: 'expense', amount: 4500, category: '식비', description: '', date: '2026-12-01' },
    ],
    matchedCount: 2,
  },
};
