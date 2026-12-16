import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import type { ParsedEntryCardData } from '../ParsedEntryCard';
import { EntryProposalCard } from './EntryProposalCard';
import type { ProposalStatus } from './assistant-types';

const today = new Date().toISOString().split('T')[0];
const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

const entry = (overrides: Partial<ParsedEntryCardData>): ParsedEntryCardData => ({
  type: 'expense',
  amount: 9000,
  category: '식비',
  description: '김치찌개',
  date: today,
  confidence: 0.95,
  selected: true,
  ...overrides,
});

const CARD_ENTRIES: ParsedEntryCardData[] = [
  entry({ description: '스타벅스 강남점', amount: 5800 }),
  entry({ category: '교통', description: '카카오T 택시', amount: 15200, date: yesterday }),
  entry({ category: '소비', description: '쿠팡', amount: 32400 }),
];

const MANY_ENTRIES: ParsedEntryCardData[] = Array.from({ length: 12 }, (_, i) =>
  entry({
    description: `가맹점 ${i + 1}`,
    amount: 3000 + i * 1700,
    category: i % 3 === 0 ? '교통' : '식비',
  })
);

const meta: Meta<typeof EntryProposalCard> = {
  title: 'Cashbook/Assistant/EntryProposalCard',
  component: EntryProposalCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    status: 'pending',
    fileKind: null,
    onToggleEntry: (index, selected) => console.log('toggle', index, selected),
    onEditEntry: (index) => console.log('edit', index),
    onEditSplit: (index) => console.log('edit split', index),
    onConfirm: () => console.log('confirm'),
    onCancel: () => console.log('cancel'),
  },
};
export default meta;

type Story = StoryObj<typeof EntryProposalCard>;

/** 카드 내역 사진에서 읽은 경우 */
export const CardStatement: Story = { args: { fileKind: 'card', entries: CARD_ENTRIES } };

/** 계좌 내역 — 송금은 따로 표시한다 */
export const AccountStatement: Story = {
  args: {
    fileKind: 'account',
    entries: [
      entry({ description: '김철수', amount: 50000, category: '소비', isTransfer: true }),
      entry({ description: '관리비', amount: 180000, category: '월세' }),
      entry({ type: 'income', description: '월급', amount: 3500000, category: '정기급여' }),
    ],
  },
};

/** 계좌 내역에 카드대금 출금이 있다 — 표시하되 기본으로 빼 둔다 */
export const AccountWithCardPayment: Story = {
  args: {
    fileKind: 'account',
    entries: [
      entry({
        description: '신한카드 출금',
        amount: 1234000,
        category: '소비',
        isCardPayment: true,
        selected: false,
      }),
      entry({ description: '김철수', amount: 50000, category: '소비', isTransfer: true }),
      entry({ description: '관리비', amount: 180000, category: '월세' }),
      entry({ type: 'income', description: '월급', amount: 3500000, category: '정기급여' }),
    ],
  },
};

/** 따로 올린 영수증과 금액이 같은 내역이 여럿 — 어느 내역에 쓸지 고른다 */
export const ReceiptToPick: Story = {
  args: {
    fileKind: 'card',
    entries: [
      entry({ description: '코스트코 양재', amount: 140000, category: '식비' }),
      entry({ description: '코스트코 광명', amount: 140000, category: '식비' }),
      entry({ type: 'income', description: '월급', amount: 3500000, category: '정기급여' }),
    ],
    pendingReceipt: {
      receiptTotal: 140000,
      items: [
        { name: '불고기', amount: 92000, category: '식비' },
        { name: '키친타월', amount: 48000, category: '소비' },
      ],
    },
    onApplyReceipt: () => {},
    onDismissReceipt: () => {},
  },
};

/** 나눌 영수증을 올렸지만 품목을 읽지 못했다 */
export const ReceiptUnread: Story = {
  args: { fileKind: 'card', entries: CARD_ENTRIES, receiptUnread: true },
};

/** 어떤 내역인지 알아보지 못한 파일 */
export const UnknownFileKind: Story = { args: { fileKind: 'unknown', entries: CARD_ENTRIES } };

/** 직접 쓴 내역인데 이미 같은 내역이 있다 — 기본으로 빼 둔다 */
export const TypedDuplicate: Story = {
  args: {
    entries: [
      entry({
        selected: false,
        duplicate: { kind: 'existing', existingDate: today, matchedDescription: '월급' },
      }),
    ],
  },
};

/** 중복·비슷한 내역·겹쳐 찍힘·낮은 신뢰도가 섞인 묶음 */
export const MixedWarnings: Story = {
  args: {
    fileKind: 'card',
    entries: [
      entry({
        selected: false,
        duplicate: { kind: 'existing', existingDate: yesterday, matchedDescription: '월급' },
      }),
      entry({
        description: '택시',
        category: '교통',
        amount: 15000,
        duplicate: { kind: 'similar', existingDate: yesterday, matchedDescription: '점심' },
      }),
      entry({
        description: '편의점',
        amount: 4200,
        selected: false,
        duplicate: {
          kind: 'batch',
          existingDate: today,
          matchedDescription: '편의점',
          matchedSourceIndex: 0,
        },
      }),
      entry({ description: '알 수 없는 결제', category: '소비', amount: 21000, confidence: 0.4 }),
    ],
  },
};

/** 건수가 많아도 접지 않고 모두 보여 준다 */
export const ManyEntries: Story = { args: { fileKind: 'card', entries: MANY_ENTRIES } };

/** 첨부 일부를 읽지 못했다 */
export const PartialFailure: Story = {
  args: { fileKind: 'card', entries: CARD_ENTRIES, failedCount: 1, totalCount: 3 },
};

export const NothingSelected: Story = {
  args: { fileKind: 'card', entries: CARD_ENTRIES.map((e) => ({ ...e, selected: false })) },
};

export const Running: Story = {
  args: { fileKind: 'card', entries: CARD_ENTRIES, status: 'running' },
};

/** 저장한 뒤 — 스위치가 사라지고 줄을 누를 수 없다 */
export const Done: Story = {
  args: { fileKind: 'card', entries: CARD_ENTRIES, status: 'done', savedCount: 3 },
};

export const Dismissed: Story = {
  args: { fileKind: 'card', entries: CARD_ENTRIES, status: 'dismissed' },
};

export const Failed: Story = {
  args: { fileKind: 'card', entries: CARD_ENTRIES, status: 'failed' },
};

function InteractiveProposal(args: ComponentProps<typeof EntryProposalCard>) {
  const [entries, setEntries] = useState(MANY_ENTRIES.slice(0, 7));
  const [status, setStatus] = useState<ProposalStatus>('pending');
  return (
    <EntryProposalCard
      {...args}
      fileKind="card"
      entries={entries}
      status={status}
      savedCount={entries.filter((e) => e.selected).length}
      onToggleEntry={(index, selected) =>
        setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, selected } : e)))
      }
      onConfirm={() => {
        setStatus('running');
        setTimeout(() => setStatus('done'), 800);
      }}
      onCancel={() => setStatus('dismissed')}
    />
  );
}

/** 스위치와 버튼을 눌러 볼 수 있는 상태 */
export const Interactive: Story = {
  render: (args) => <InteractiveProposal {...args} />,
};

/** 카드 내역과 영수증을 함께 올린 경우 — 같은 결제가 나눠진 내역으로 오고, 저장 건수는 조각 수로 센다 */
export const WithReceiptSplit: Story = {
  args: {
    fileKind: 'card',
    entries: [
      CARD_ENTRIES[0],
      entry({
        description: '코스트코',
        amount: 140000,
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
      }),
      CARD_ENTRIES[1],
    ],
  },
};
