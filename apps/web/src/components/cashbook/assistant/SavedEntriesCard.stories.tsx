import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { SavedEntriesCard } from './SavedEntriesCard';
import type { SavedEntriesCardData, SavedEntry } from './assistant-types';
import type { CategoryVisualSource } from './category-visual';

const today = new Date().toISOString().split('T')[0];
const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

const CATEGORIES: CategoryVisualSource[] = [
  { name: '식비', group: 'expense', icon: 'bowl_food', color: '#E8837A' },
  { name: '교통', group: 'expense', icon: 'bus', color: '#5C9CE6' },
  { name: '정기급여', group: 'income', icon: 'wallet', color: '#4CAF86' },
];

const LUNCH: SavedEntry = {
  id: 'e1',
  type: 'expense',
  amount: 9000,
  category: '식비',
  description: '김치찌개',
  date: today,
};
const TAXI: SavedEntry = {
  id: 'e2',
  type: 'expense',
  amount: 15000,
  category: '교통',
  description: '택시',
  date: yesterday,
};
const SALARY: SavedEntry = {
  id: 'e3',
  type: 'income',
  amount: 3500000,
  category: '정기급여',
  description: '월급',
  date: today,
};

const meta: Meta<typeof SavedEntriesCard> = {
  title: 'Cashbook/Assistant/SavedEntriesCard',
  component: SavedEntriesCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    categories: CATEGORIES,
    status: 'saved',
    onUndo: () => console.log('undo'),
    onEditEntry: (index) => console.log('edit', index),
  },
};
export default meta;

type Story = StoryObj<typeof SavedEntriesCard>;

/** 한 건을 바로 저장했다 */
export const Single: Story = { args: { entries: [LUNCH] } };

export const Multiple: Story = { args: { entries: [LUNCH, TAXI, SALARY] } };

export const Undoing: Story = { args: { entries: [LUNCH], status: 'undoing' } };

/** 되돌린 뒤 — 줄이 흐려지고 버튼이 사라진다 */
export const Undone: Story = { args: { entries: [LUNCH, TAXI], status: 'undone' } };

export const EmptyDescription: Story = {
  args: { entries: [{ ...TAXI, description: '' }] },
};

/** 지워진 카테고리처럼 아이콘을 못 찾으면 회색 기본값 */
export const UnknownCategory: Story = {
  args: { entries: [{ ...LUNCH, category: '없어진 카테고리' }] },
};

export const LongText: Story = {
  args: {
    entries: [
      {
        ...LUNCH,
        category: '아주 긴 이름을 가진 카테고리 이름입니다 정말로 길어요',
        description:
          '회사 근처 새로 생긴 김치찌개 집에서 팀 점심 회식으로 먹은 김치찌개와 계란말이',
        amount: 123456789,
      },
    ],
  },
};

function InteractiveSaved(args: ComponentProps<typeof SavedEntriesCard>) {
  const [status, setStatus] = useState<SavedEntriesCardData['status']>('saved');
  return (
    <SavedEntriesCard
      {...args}
      entries={[LUNCH, TAXI]}
      status={status}
      onUndo={() => {
        setStatus('undoing');
        setTimeout(() => setStatus('undone'), 800);
      }}
    />
  );
}

/** 되돌리기까지 눌러 볼 수 있는 상태 */
export const Interactive: Story = {
  render: (args) => <InteractiveSaved {...args} />,
};
