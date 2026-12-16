import type { Meta, StoryObj } from '@storybook/react';
import { Timestamp } from 'firebase/firestore';
import { OverlayProvider } from 'overlay-kit';
import { Sheet } from '@uandi/ui';
import type { CashbookCategory } from '@/types';
import {
  AiBulkPreviewSheet,
  AiBulkPreviewSheetBody,
  type InitialParsedEntry,
} from './AiBulkPreviewSheet';

const today = new Date().toISOString().split('T')[0];

const mockCategories: CashbookCategory[] = [
  {
    id: 'c1',
    coupleId: 'couple1',
    group: 'expense',
    subGroup: 'variable_common',
    name: '식비',
    icon: 'utensils',
    color: '#FF7043',
    isDefault: true,
    sortOrder: 0,
    createdAt: Timestamp.fromDate(new Date()),
  },
  {
    id: 'c2',
    coupleId: 'couple1',
    group: 'expense',
    subGroup: 'variable_common',
    name: '교통',
    icon: 'bus',
    color: '#42A5F5',
    isDefault: true,
    sortOrder: 1,
    createdAt: Timestamp.fromDate(new Date()),
  },
  {
    id: 'c3',
    coupleId: 'couple1',
    group: 'income',
    subGroup: 'regular_income',
    name: '정기급여',
    icon: 'wallet',
    color: '#4CAF86',
    isDefault: true,
    sortOrder: 0,
    createdAt: Timestamp.fromDate(new Date()),
  },
];

const threeEntries: InitialParsedEntry[] = [
  {
    type: 'expense',
    amount: 9000,
    category: '식비',
    description: '김치찌개',
    date: today,
    confidence: 0.95,
  },
  {
    type: 'expense',
    amount: 15000,
    category: '교통',
    description: '택시',
    date: today,
    confidence: 0.9,
  },
  {
    type: 'income',
    amount: 3500000,
    category: '정기급여',
    description: '월급',
    date: today,
    confidence: 0.98,
  },
];

const mixedConfidence: InitialParsedEntry[] = [
  {
    type: 'expense',
    amount: 9000,
    category: '식비',
    description: '김치찌개',
    date: today,
    confidence: 0.95,
  },
  {
    type: 'expense',
    amount: 15000,
    category: '기타',
    description: '알 수 없음',
    date: today,
    confidence: 0.35,
  },
  {
    type: 'expense',
    amount: 12000,
    category: '식비',
    description: '카페',
    date: today,
    confidence: 0.55,
  },
];

const oneEntry: InitialParsedEntry[] = [threeEntries[0]];

const tenEntries: InitialParsedEntry[] = Array.from({ length: 10 }, (_, i) => ({
  type: 'expense',
  amount: (i + 1) * 1000,
  category: i % 2 === 0 ? '식비' : '교통',
  description: `항목 ${i + 1}`,
  date: today,
  confidence: 0.8 + (i % 3) * 0.05,
}));

const meta: Meta<typeof AiBulkPreviewSheet> = {
  title: 'Cashbook/AiBulkPreviewSheet',
  component: AiBulkPreviewSheet,
  decorators: [
    (Story) => (
      <OverlayProvider>
        <Sheet open>
          <Story />
        </Sheet>
      </OverlayProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AiBulkPreviewSheet>;

const commonArgs = {
  categories: mockCategories,
  // null이면 기존 내역(중복 검사 대상)을 조회하지 않는다 — 스토리북에는 Firestore가 없다
  coupleId: null,
  createdBy: 'user-1',
  onConfirm: (entries: unknown) => console.log('confirm', entries),
  onClose: () => console.log('close'),
};

export const ThreeEntries: Story = {
  args: {
    ...commonArgs,
    initialEntries: threeEntries,
  },
};

export const MixedConfidence: Story = {
  args: {
    ...commonArgs,
    initialEntries: mixedConfidence,
  },
};

export const SingleEntry: Story = {
  args: {
    ...commonArgs,
    initialEntries: oneEntry,
  },
};

export const TenEntries: Story = {
  args: {
    ...commonArgs,
    initialEntries: tenEntries,
  },
};

const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

/** 중복·겹쳐 찍힘은 기본 제외(빨강), 송금·비슷한 내역은 추가 대상에 둔 채 확인 안내(노랑) */
export const DuplicatesAndReviewItems: Story = {
  render: () => (
    <AiBulkPreviewSheetBody
      {...commonArgs}
      initialAnnotatedEntries={[
        { ...threeEntries[0], selected: true },
        {
          ...threeEntries[1],
          duplicate: {
            kind: 'existing',
            existingId: 'e1',
            existingDate: today,
            matchedDescription: '택시',
          },
          selected: false,
        },
        {
          type: 'expense',
          amount: 15000,
          category: '교통',
          description: '택시',
          date: today,
          confidence: 0.9,
          duplicate: {
            kind: 'batch',
            existingDate: today,
            matchedDescription: '택시',
            matchedSourceIndex: 0,
          },
          selected: false,
        },
        {
          type: 'expense',
          amount: 9000,
          category: '식비',
          description: '김밥천국',
          date: today,
          confidence: 0.9,
          duplicate: {
            kind: 'similar',
            existingId: 'e2',
            existingDate: yesterday,
            matchedDescription: '점심',
          },
          selected: true,
        },
        {
          type: 'expense',
          amount: 50000,
          category: '식비',
          description: '김엄마',
          date: today,
          confidence: 0.85,
          isTransfer: true,
          selected: true,
        },
      ]}
    />
  ),
};

/** 따로 올린 영수증과 금액이 같은 내역이 여럿(또는 없음) — 어느 내역에 쓸지 고르게 한다. 수입 카드에는 버튼이 없다 */
export const ReceiptToPick: Story = {
  render: () => (
    <AiBulkPreviewSheetBody
      {...commonArgs}
      unassignedReceipt={{
        items: [
          { name: '불고기', amount: 92000, category: '식비' },
          { name: '세제', amount: 48000, category: '쇼핑' },
        ],
        receiptTotal: 140000,
      }}
      initialAnnotatedEntries={[
        { ...threeEntries[0], amount: 140000, description: '코스트코 양재', selected: true },
        { ...threeEntries[0], amount: 140000, description: '코스트코 광명', selected: true },
        { ...threeEntries[2], selected: true },
      ]}
    />
  ),
};

/** 나눌 영수증이 금액이 같은 내역 한 건에 붙은 경우 — 코스트코 결제가 나눠진 카드로 보이고, 버튼의 건수는 조각 수로 센다 */
export const WithReceiptSplit: Story = {
  render: () => (
    <AiBulkPreviewSheetBody
      {...commonArgs}
      categories={[
        ...mockCategories,
        { ...mockCategories[0], id: 'c-supplies', name: '소모품', icon: 'package', sortOrder: 9 },
      ]}
      initialAnnotatedEntries={[
        { ...threeEntries[0], selected: true },
        {
          type: 'expense',
          amount: 140000,
          category: '식비',
          description: '코스트코',
          date: today,
          confidence: 0.95,
          selected: true,
          split: {
            parts: [
              { category: '식비', amount: 92000 },
              { category: '소모품', amount: 48000 },
            ],
            items: [
              { id: 'item-0', name: '불고기', amount: 38000, category: '' },
              { id: 'item-1', name: '연어', amount: 34000, category: '' },
              { id: 'item-2', name: '우유', amount: 20000, category: '' },
              { id: 'item-3', name: '키친타월', amount: 26000, category: '소모품' },
              { id: 'item-4', name: '세제', amount: 22000, category: '소모품' },
            ],
            receiptTotal: 140000,
          },
        },
        { ...threeEntries[1], selected: true },
      ]}
    />
  ),
};
