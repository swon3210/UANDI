import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { EntryEditProposalCard } from './EntryEditProposalCard';
import type { EntryEditRow } from './assistant-types';
import type { CategoryVisualSource } from './category-visual';

const CATEGORIES: CategoryVisualSource[] = [
  { name: '자기계발', group: 'expense', icon: 'book_open', color: '#8E7CC3' },
  { name: '운동', group: 'expense', icon: 'barbell', color: '#4CAF86' },
  { name: '식비', group: 'expense', icon: 'bowl_food', color: '#E8837A' },
  { name: '교통', group: 'expense', icon: 'bus', color: '#5C9CE6' },
];

const UM2M: EntryEditRow = {
  id: 'e1',
  type: 'expense',
  amount: 200000,
  category: '자기계발',
  description: '유엠투엠',
  date: '2026-10-07',
  selected: true,
};

const TAXIS: EntryEditRow[] = [
  {
    id: 't1',
    type: 'expense',
    amount: 15000,
    category: '교통',
    description: '카카오T 택시',
    date: '2026-12-03',
    selected: true,
  },
  {
    id: 't2',
    type: 'expense',
    amount: 8200,
    category: '교통',
    description: '카카오T 택시',
    date: '2026-11-28',
    selected: true,
  },
  {
    id: 't3',
    type: 'expense',
    amount: 23100,
    category: '교통',
    description: '카카오T 택시 심야',
    date: '2026-11-15',
    selected: true,
  },
];

const meta: Meta<typeof EntryEditProposalCard> = {
  title: 'Cashbook/Assistant/EntryEditProposalCard',
  component: EntryEditProposalCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    operation: 'update',
    changes: { category: '운동' },
    entries: [UM2M],
    matchedCount: 1,
    range: { start: '2026-10-01', end: '2026-10-31' },
    status: 'pending',
    categories: CATEGORIES,
    onToggleEntry: (index, selected) => console.log('toggle', index, selected),
    onConfirm: () => console.log('confirm'),
    onCancel: () => console.log('cancel'),
  },
};
export default meta;

type Story = StoryObj<typeof EntryEditProposalCard>;

/** 고르기를 직접 눌러 볼 수 있게 상태를 들고 있는 래퍼 */
function Interactive(props: ComponentProps<typeof EntryEditProposalCard>) {
  const [entries, setEntries] = useState(props.entries);
  return (
    <EntryEditProposalCard
      {...props}
      entries={entries}
      onToggleEntry={(index, selected) =>
        setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, selected } : e)))
      }
    />
  );
}

/** "10월에 유엠투엠에서 20만원 입력한 거 카테고리를 운동으로 바꿔줘" */
export const UpdateCategory: Story = {};

/** 여러 값을 함께 바꾸는 경우 (금액·날짜·내용) */
export const UpdateManyFields: Story = {
  args: {
    changes: { amount: 180000, date: '2026-10-08', description: '유엠투엠 10월 회비' },
  },
};

/** "카카오T 택시 지난달 거 다 지워줘" — 여러 건, 하나는 빼 둔 상태 */
export const DeleteMany: Story = {
  render: (args) => <Interactive {...args} />,
  args: {
    operation: 'delete',
    changes: undefined,
    entries: [TAXIS[0], { ...TAXIS[1], selected: false }, TAXIS[2]],
    matchedCount: 3,
    range: { start: '2026-09-05', end: '2026-12-04' },
  },
};

/** 고른 내역이 없으면 버튼이 막힌다 */
export const NothingSelected: Story = {
  args: { entries: [{ ...UM2M, selected: false }] },
};

/** 조건에 맞는 내역이 많아 일부만 보여 줄 때 */
export const TooMany: Story = {
  args: {
    operation: 'delete',
    changes: undefined,
    entries: TAXIS,
    matchedCount: 47,
    range: { start: '2026-09-05', end: '2026-12-04' },
  },
};

export const Running: Story = { args: { status: 'running' } };

export const UpdateDone: Story = { args: { status: 'done', doneCount: 1 } };

export const DeleteDone: Story = {
  args: { operation: 'delete', changes: undefined, entries: TAXIS, status: 'done', doneCount: 3 },
};

export const Dismissed: Story = { args: { status: 'dismissed' } };

export const Failed: Story = { args: { status: 'failed' } };

export const LongText: Story = {
  args: {
    changes: { category: '아주 긴 이름을 가진 카테고리 이름입니다' },
    entries: [
      {
        ...UM2M,
        description: '주식회사 유엠투엠 피트니스 앤 웰니스 강남 본점 정기 회원권 3개월',
      },
    ],
  },
};
