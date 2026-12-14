import type { Meta, StoryObj } from '@storybook/react';
import { Sheet } from '@uandi/ui';
import { SplitEntrySheet } from './SplitEntrySheet';

const EXPENSE_CATEGORIES = ['식비', '소모품', '데이트', '여행', '여가', '개인 식비', '교통'];

const meta: Meta<typeof SplitEntrySheet> = {
  title: 'Cashbook/SplitEntrySheet',
  component: SplitEntrySheet,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <Sheet open>
        <Story />
      </Sheet>
    ),
  ],
  args: {
    entry: {
      type: 'expense',
      amount: 140000,
      category: '식비',
      description: '코스트코',
      date: new Date('2026-12-14T12:00:00'),
    },
    categoryNames: EXPENSE_CATEGORIES,
    currency: 'KRW',
    onSubmit: (parts) => console.log('split', parts),
    onClose: () => {},
  },
};

export default meta;
type Story = StoryObj<typeof SplitEntrySheet>;

/** 막 열었을 때 — 전액이 원래 카테고리에 남아 있고 빈 줄 하나. 나누기 버튼은 꺼져 있다 */
export const Default: Story = {};

/** 소모품 48,000원을 떼어 낸 상태 — 남는 금액 92,000원, "2건으로 나누기" 활성 */
export const TwoWay: Story = {
  args: { initialRows: [{ category: '소모품', amount: 48000 }] },
};

/** 세 카테고리로 나누기 */
export const ThreeWay: Story = {
  args: {
    initialRows: [
      { category: '소모품', amount: 48000 },
      { category: '여행', amount: 20000 },
    ],
  },
};

/** 떼어 낸 금액이 원래 금액을 넘음 — 남는 금액이 경고색, 안내 문구, 버튼 비활성 */
export const OverAmount: Story = {
  args: {
    initialRows: [
      { category: '소모품', amount: 90000 },
      { category: '여행', amount: 60000 },
    ],
  },
};

/** 금액은 적었지만 카테고리를 고르지 않음 — 버튼 비활성 */
export const MissingCategory: Story = {
  args: { initialRows: [{ category: '', amount: 48000 }] },
};

/** 긴 메모와 긴 카테고리 이름 — 한 줄에서 말줄임 */
export const LongText: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 1234500,
      category: '부모님 생신·명절 선물과 용돈',
      description: '코스트코 양재점 연말 장보기(부모님 선물 세트 + 생필품 + 크리스마스 파티 음식)',
      date: new Date('2026-12-24T12:00:00'),
    },
    categoryNames: [
      ...EXPENSE_CATEGORIES,
      '부모님 생신·명절 선물과 용돈',
      '반려동물 병원·사료·용품',
    ],
    initialRows: [{ category: '반려동물 병원·사료·용품', amount: 234500 }],
  },
};

/** 메모가 없는 내역 — 날짜만 보인다 */
export const NoMemo: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 56000,
      category: '식비',
      description: '',
      date: new Date('2026-12-02T12:00:00'),
    },
  },
};

/** 수입 내역 — 금액이 수입색 */
export const Income: Story = {
  args: {
    entry: {
      type: 'income',
      amount: 500000,
      category: '부업',
      description: '외주 + 중고 판매',
      date: new Date('2026-12-10T12:00:00'),
    },
    categoryNames: ['정기급여', '상여', '인센티브', '부업'],
    initialRows: [{ category: '인센티브', amount: 120000 }],
  },
};

/** 달러 가계부 — 금액 입력에 통화 기호와 소수 */
export const UsdCurrency: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 18450,
      category: '식비',
      description: 'Costco',
      date: new Date('2026-12-14T12:00:00'),
    },
    currency: 'USD',
    initialRows: [{ category: '소모품', amount: 6250 }],
  },
};

/** 지워진 카테고리를 쓰던 내역 — 원래 카테고리를 선택지 맨 앞에 넣는다 */
export const OrphanCategory: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 80000,
      category: '옛 카테고리',
      description: '이마트',
      date: new Date('2026-12-05T12:00:00'),
    },
  },
};

/** 저장 중 — 버튼 비활성 */
export const Submitting: Story = {
  args: { initialRows: [{ category: '소모품', amount: 48000 }], isSubmitting: true },
};
