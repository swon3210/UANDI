import type { Meta, StoryObj } from '@storybook/react';
import { Timestamp } from 'firebase/firestore';
import { CategoryItem } from './CategoryItem';
import type { CashbookCategory } from '@/types';

const meta: Meta<typeof CategoryItem> = {
  title: 'Cashbook/CategoryItem',
  component: CategoryItem,
};

export default meta;
type Story = StoryObj<typeof CategoryItem>;

const mockCategory: CashbookCategory = {
  id: '1',
  coupleId: 'couple-1',
  group: 'income',
  subGroup: 'regular_income',
  name: '정기급여',
  icon: 'wallet',
  color: '#4CAF86',
  isDefault: true,
  sortOrder: 0,
  parentCategoryId: null,
  description: '',
  examples: [],
  createdAt: Timestamp.now(),
};

export const Default: Story = {
  args: {
    category: mockCategory,
    onEdit: () => {},
  },
};

/** 정기 발생이 있으면 오른쪽에 주기를 보여 준다 */
export const WithRecurrence: Story = {
  args: {
    category: {
      ...mockCategory,
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '월세',
      icon: 'house',
      color: '#D8635A',
      recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 25, autoRecord: true },
    },
    onEdit: () => {},
  },
};

export const ExpenseCategory: Story = {
  args: {
    category: {
      ...mockCategory,
      group: 'expense',
      subGroup: 'fixed_expense',
      name: '월세',
      icon: 'house',
      color: '#D8635A',
    },
    onEdit: () => {},
  },
};

export const LongName: Story = {
  args: {
    category: {
      ...mockCategory,
      name: '아주 긴 카테고리 이름이라 배지 앞에서 잘려야 해요',
      recurrence: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 25 },
    },
    onEdit: () => {},
  },
};
