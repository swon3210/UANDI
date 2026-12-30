import type { Meta, StoryObj } from '@storybook/react';
import { Timestamp } from 'firebase/firestore';
import type { CashbookEntry, CashbookCategory } from '@/types';
import { EntryCard } from './EntryCard';

const now = Timestamp.fromDate(new Date('2026-06-20T12:00:00'));

function makeEntry(overrides: Partial<CashbookEntry> = {}): CashbookEntry {
  return {
    id: 'e1',
    coupleId: 'c1',
    createdBy: 'u1',
    type: 'expense',
    amount: 12000,
    category: '식비',
    description: '점심 김치찌개',
    date: now,
    createdAt: now,
    ...overrides,
  };
}

const foodCategory: CashbookCategory = {
  id: 'cat-food',
  coupleId: 'c1',
  group: 'expense',
  subGroup: 'variable_common',
  name: '식비',
  icon: 'utensils',
  color: '#FF7043',
  isDefault: true,
  sortOrder: 0,
  parentCategoryId: null,
  description: '',
  examples: [],
  createdAt: now,
};

const meta: Meta<typeof EntryCard> = {
  title: 'Cashbook/EntryCard',
  component: EntryCard,
  args: {
    onClick: () => console.log('clicked'),
    category: foodCategory,
  },
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof EntryCard>;

export const WithAuthorPhoto: Story = {
  args: {
    entry: makeEntry(),
    author: { displayName: '지수', photoURL: 'https://i.pravatar.cc/100?img=5' },
  },
};

export const WithAuthorInitial: Story = {
  args: {
    entry: makeEntry({ description: '저녁 외식' }),
    author: { displayName: '현우', photoURL: null },
  },
};

export const IncomeWithAuthor: Story = {
  args: {
    entry: makeEntry({
      type: 'income',
      amount: 3500000,
      category: '급여',
      description: '월급',
    }),
    author: { displayName: '지수', photoURL: null },
  },
};

/** author 미전달 시 아바타 없이 기존 레이아웃 그대로. */
export const WithoutAuthor: Story = {
  args: {
    entry: makeEntry(),
  },
};

export const NoDescriptionWithAuthor: Story = {
  args: {
    entry: makeEntry({ description: '' }),
    author: { displayName: '현우', photoURL: null },
  },
};

export const ShowDateWithAuthor: Story = {
  args: {
    entry: makeEntry(),
    showDate: true,
    author: { displayName: '지수', photoURL: null },
  },
};

/** 정기 발생 자동 기록으로 생긴 내역: 카테고리 옆 "자동" 배지, 메모 없음. */
export const AutoRecorded: Story = {
  args: {
    entry: makeEntry({
      id: 'recurrence-cat-rent-2026-06',
      amount: 800000,
      category: '월세',
      description: '',
      autoRecord: { categoryId: 'cat-rent', month: '2026-06' },
    }),
    category: {
      ...foodCategory,
      id: 'cat-rent',
      name: '월세',
      icon: 'house',
      subGroup: 'fixed_expense',
    },
    author: { displayName: '현우', photoURL: null },
  },
};

/** 저축·투자 내역: 지출이 아니라 모은 돈 색 (docs/pages/inner/cashbook-saving.md). */
export const Saving: Story = {
  args: {
    entry: makeEntry({ amount: 1500000, category: '적금', description: '정기적금' }),
    category: {
      ...foodCategory,
      id: 'cat-deposit',
      name: '적금',
      icon: 'piggy_bank',
      color: '#6A6FD8',
      subGroup: 'saving',
    },
    author: { displayName: '지수', photoURL: null },
  },
};

/** 내역 나누기로 생긴 내역: 카테고리 옆 "나눔" 배지 (docs/pages/inner/cashbook-split.md). */
export const SplitPart: Story = {
  args: {
    entry: makeEntry({
      amount: 92000,
      description: '코스트코',
      splitGroup: { id: 'group-1', total: 140000 },
    }),
    author: { displayName: '지은', photoURL: null },
  },
};

/** 나눈 내역 + 긴 카테고리 이름·긴 메모: 배지가 밀려나지 않고 메모는 말줄임. */
export const SplitPartLongText: Story = {
  args: {
    entry: makeEntry({
      amount: 48000,
      category: '반려동물 병원·사료·용품',
      description: '코스트코 양재점 연말 장보기(부모님 선물 세트 + 생필품 + 크리스마스 파티 음식)',
      splitGroup: { id: 'group-1', total: 140000 },
    }),
    author: { displayName: '지은', photoURL: null },
  },
};
