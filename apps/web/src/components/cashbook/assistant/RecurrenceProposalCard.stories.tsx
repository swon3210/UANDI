import type { Meta, StoryObj } from '@storybook/react';
import { RecurrenceProposalCard } from './RecurrenceProposalCard';

const MEMBERS = [
  { uid: 'me', isMe: true, name: '세진' },
  { uid: 'partner', isMe: false, name: '민지' },
];

const meta: Meta<typeof RecurrenceProposalCard> = {
  title: 'Cashbook/Assistant/RecurrenceProposalCard',
  component: RecurrenceProposalCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    mode: 'set',
    name: '월세',
    icon: 'house',
    color: '#8E7CC3',
    group: 'expense',
    subGroup: 'fixed_expense',
    before: null,
    after: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 25, expectedAmount: 800000 },
    members: MEMBERS,
    status: 'pending',
    onConfirm: () => console.log('confirm'),
    onCancel: () => console.log('cancel'),
  },
};
export default meta;

type Story = StoryObj<typeof RecurrenceProposalCard>;

/** "월세 매달 25일 80만원 등록해줘" — 이미 있는 고정 지출 카테고리에 처음 등록 */
export const Register: Story = {};

/** "넷플릭스 매달 15일 17000원 자동 기록으로 등록해줘" — 없는 카테고리를 같은 카드에서 만든다 */
export const RegisterNewCategoryWithAutoRecord: Story = {
  args: {
    name: '넷플릭스',
    icon: 'film_slate',
    color: '#E8837A',
    isNewCategory: true,
    after: {
      enabled: true,
      kind: 'dayOfMonth',
      dayOfMonth: 15,
      expectedAmount: 17000,
      autoRecord: true,
      payerUid: 'me',
    },
  },
};

/** "월급은 매달 25일에 들어와" — 정기 수입 */
export const RegisterIncome: Story = {
  args: {
    name: '정기급여',
    icon: 'wallet',
    color: '#4CAF86',
    group: 'income',
    subGroup: 'regular_income',
    after: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 25, expectedAmount: null },
  },
};

/** "헬스 매달 5일 6만원 등록해줘" — 변동 지출 카테고리를 고정 지출로 옮기면서 등록 */
export const RegisterMovingSubGroup: Story = {
  args: {
    name: '헬스',
    icon: 'barbell',
    color: '#5C9CE6',
    moveFrom: 'variable_common',
    after: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 5, expectedAmount: 60000 },
  },
};

/** 분기마다, 마지막 주 금요일, 3일 전 알림, 짝꿍이 내는 자동 기록 */
export const RegisterEveryOption: Story = {
  args: {
    name: '자동차 보험',
    icon: 'shield_check',
    after: {
      enabled: true,
      kind: 'nthWeekday',
      week: -1,
      weekday: 5,
      intervalMonths: 3,
      anchorMonth: '2026-12',
      leadDays: 3,
      expectedAmount: 240000,
      autoRecord: true,
      payerUid: 'partner',
    },
  },
};

/** "월세 매달 27일로 바꿔줘" — 바뀌는 항목만 전 → 후 */
export const UpdateDay: Story = {
  args: {
    before: {
      enabled: true,
      kind: 'dayOfMonth',
      dayOfMonth: 25,
      expectedAmount: 800000,
      leadDays: 3,
    },
    after: {
      enabled: true,
      kind: 'dayOfMonth',
      dayOfMonth: 27,
      expectedAmount: 800000,
      leadDays: 3,
    },
  },
};

/** 금액과 자동 기록을 함께 바꿈 */
export const UpdateAmountAndAutoRecord: Story = {
  args: {
    before: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 25, expectedAmount: 800000 },
    after: {
      enabled: true,
      kind: 'dayOfMonth',
      dayOfMonth: 25,
      expectedAmount: 850000,
      autoRecord: true,
      payerUid: 'partner',
    },
  },
};

/** "넷플릭스 고정 지출 해제해줘" */
export const Remove: Story = {
  args: {
    mode: 'remove',
    name: '넷플릭스',
    icon: 'film_slate',
    color: '#E8837A',
    before: { enabled: true, kind: 'dayOfMonth', dayOfMonth: 15, expectedAmount: 17000 },
    after: { enabled: false, kind: 'dayOfMonth', dayOfMonth: 15, expectedAmount: 17000 },
  },
};

export const Running: Story = { args: { status: 'running' } };

export const RegisterDone: Story = { args: { status: 'done' } };

export const RemoveDone: Story = { args: { ...Remove.args, status: 'done' } };

export const Dismissed: Story = { args: { status: 'dismissed' } };

/** 새 카테고리 이름이 이미 있을 때 등 */
export const FailedDuplicateName: Story = {
  args: {
    ...RegisterNewCategoryWithAutoRecord.args,
    status: 'failed',
    errorCode: 'DUPLICATE_NAME',
  },
};

export const Failed: Story = { args: { status: 'failed' } };

/** 이름이 긴 카테고리 */
export const LongName: Story = {
  args: {
    name: '아파트 관리비와 장기수선충당금과 주차비를 모두 합친 것',
    isNewCategory: true,
  },
};
