import type { Meta, StoryObj } from '@storybook/react';
import { ParsedEntryCard } from './ParsedEntryCard';

const meta: Meta<typeof ParsedEntryCard> = {
  title: 'Cashbook/ParsedEntryCard',
  component: ParsedEntryCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ParsedEntryCard>;

const today = new Date().toISOString().split('T')[0];
const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

const commonHandlers = {
  onClick: () => console.log('clicked'),
  onToggleSelected: (v: boolean) => console.log('toggle', v),
};

export const ExpenseHighConfidence: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '김치찌개',
      date: today,
      confidence: 0.95,
      selected: true,
    },
  },
};

export const IncomeHighConfidence: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'income',
      amount: 3500000,
      category: '정기급여',
      description: '월급',
      date: today,
      confidence: 0.98,
      selected: true,
    },
  },
};

export const LowConfidence: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 15000,
      category: '기타',
      description: '알 수 없는 지출',
      date: today,
      confidence: 0.4,
      selected: true,
    },
  },
};

export const EmptyDescription: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 15000,
      category: '교통',
      description: '',
      date: today,
      confidence: 0.85,
      selected: true,
    },
  },
};

export const LongCategoryAndDescription: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 250000,
      category: '아주 긴 카테고리 이름 예시',
      description:
        '아주아주 긴 설명 텍스트가 한 줄에 다 들어가지 않는 경우를 확인하기 위한 예시입니다',
      date: today,
      confidence: 0.9,
      selected: true,
    },
  },
};

export const DuplicateUnselected: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 5500,
      category: '식비',
      description: '스타벅스 아메리카노',
      date: today,
      confidence: 0.92,
      duplicate: {
        kind: 'existing',
        existingId: 'entry-1',
        existingDate: today,
        matchedDescription: '스타벅스 아메리카노',
      },
      selected: false,
    },
  },
};

export const DuplicateAdjacentDate: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 12000,
      category: '교통',
      description: '택시비',
      date: today,
      confidence: 0.88,
      duplicate: {
        kind: 'existing',
        existingId: 'entry-2',
        existingDate: yesterday,
        matchedDescription: '택시비',
      },
      selected: false,
    },
  },
};

export const DuplicateButReSelected: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 5500,
      category: '식비',
      description: '스타벅스 아메리카노 (오후)',
      date: today,
      confidence: 0.92,
      duplicate: {
        kind: 'existing',
        existingId: 'entry-1',
        existingDate: today,
        matchedDescription: '스타벅스 아메리카노 (오후)',
      },
      selected: true,
    },
  },
};

/** 하루 차이로 같은 금액의 내역이 있지만 설명이 달라 확실하지 않음 → 추가 대상에 둔 채 표시만 */
export const SimilarKeptSelected: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '김치찌개',
      date: today,
      confidence: 0.92,
      duplicate: {
        kind: 'similar',
        existingId: 'entry-3',
        existingDate: yesterday,
        matchedDescription: '점심',
      },
      selected: true,
    },
  },
};

/** 겹쳐 찍은 스크린샷에서 같은 내역이 다시 나옴 → 기본 제외 */
export const BatchDuplicateUnselected: Story = {
  args: {
    ...commonHandlers,
    entry: {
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
  },
};

/** 카드 명세서 PDF: 2쪽 이용내역의 거래가 3쪽 상세 표에 다시 적힘(설명이 조금 다름) → 기본 제외 */
export const BatchDuplicateFromStatement: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 1569993,
      category: '교육',
      description: 'CFA INSTITUTE 수업료',
      date: today,
      confidence: 0.9,
      duplicate: {
        kind: 'batch',
        existingDate: today,
        matchedDescription: 'CFA INSTITUTE',
        matchedSourceIndex: 1,
      },
      selected: false,
    },
  },
};

/** 통장 내역의 단순 송금 → 추가 대상에 둔 채 확인 표시 */
export const Transfer: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 50000,
      category: '가족',
      description: '김엄마',
      date: today,
      confidence: 0.85,
      isTransfer: true,
      selected: true,
    },
  },
};

/** 계좌 내역의 카드대금 출금 — 표시는 하되 기본으로 추가에서 빠져 있다 */
export const CardPayment: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 1234000,
      category: '소비',
      description: '신한카드 출금',
      date: today,
      confidence: 0.9,
      isCardPayment: true,
      selected: false,
    },
  },
};

export const TransferWithLongCategory: Story = {
  args: {
    ...commonHandlers,
    entry: {
      type: 'expense',
      amount: 300000,
      category: '아주 긴 카테고리 이름 예시',
      description: '토스 송금 홍길동',
      date: today,
      confidence: 0.6,
      isTransfer: true,
      duplicate: {
        kind: 'similar',
        existingId: 'entry-4',
        existingDate: yesterday,
        matchedDescription: '점심',
      },
      selected: true,
    },
  },
};

// ── 영수증으로 나눠진 내역 (docs/pages/inner/cashbook-split.md 「3단계」) ──

const COSTCO_SPLIT = {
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
};

const costcoEntry = {
  type: 'expense' as const,
  amount: 140000,
  category: '식비',
  description: '코스트코',
  date: today,
  confidence: 0.95,
  selected: true,
  split: COSTCO_SPLIT,
};

const splitHandlers = { ...commonHandlers, onEditSplit: () => console.log('edit split') };

/** 카드 내역과 영수증을 함께 올려 나눠진 내역 — 배지와 조각 줄. 조각 줄을 누르면 나누기 시트가 열린다 */
/** 아직 나누지 않은 카드 — 추가에 포함돼 있으면 아래에 [여러 카테고리로 나누기] 줄이 보인다. */
export const SplitStartAvailable: Story = {
  args: { ...splitHandlers, entry: { ...costcoEntry, split: undefined } },
};

/** 추가에서 뺀 카드(중복 의심 등)에는 나누기 줄이 없다. */
export const SplitStartHiddenWhenExcluded: Story = {
  args: { ...splitHandlers, entry: { ...costcoEntry, split: undefined, selected: false } },
};

/** 따로 올린 영수증을 어느 내역에 쓸지 정해지지 않았을 때 — 나누기 줄 자리에 [이 내역에 영수증 쓰기] */
export const ReceiptApplyAvailable: Story = {
  args: {
    ...splitHandlers,
    onApplyReceipt: () => console.log('apply receipt'),
    entry: { ...costcoEntry, split: undefined },
  },
};

export const SplitByReceipt: Story = { args: { ...splitHandlers, entry: costcoEntry } };

/** 세 조각 + 긴 메모·카테고리 이름 — 조각 줄이 줄바꿈된다 */
export const SplitThreeWayLongText: Story = {
  args: {
    ...splitHandlers,
    entry: {
      ...costcoEntry,
      amount: 312400,
      description: '코스트코 양재점 연말 장보기 겸 캠핑 준비',
      split: {
        ...COSTCO_SPLIT,
        parts: [
          { category: '식비', amount: 154140 },
          { category: '생활용품·소모품', amount: 88460 },
          { category: '여행', amount: 69800 },
        ],
      },
    },
  },
};

/** 이미 기록된 결제라 중복 의심으로 빠진 나눠진 내역 */
export const SplitDuplicate: Story = {
  args: {
    ...splitHandlers,
    entry: {
      ...costcoEntry,
      selected: false,
      duplicate: { kind: 'existing', existingDate: today, matchedDescription: '코스트코' },
    },
  },
};

/** 지난 카드(읽기 전용) — 조각은 보이지만 누를 수 없다 */
export const SplitReadOnly: Story = {
  args: { ...splitHandlers, entry: costcoEntry, readOnly: true },
};
