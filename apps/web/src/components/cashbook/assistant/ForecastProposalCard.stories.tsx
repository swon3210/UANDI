import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { ForecastProposalCard } from './ForecastProposalCard';
import type { ForecastSnapshot, ProposalStatus } from './assistant-types';

// 오늘 2026-12-21부터 3개월(92일). 일별 잔액을 이벤트(며칠 뒤 ±금액)로 만든다.
const DAYS = 92;
const START = new Date(2026, 11, 21);

function dateAt(offset: number): string {
  const d = new Date(START);
  d.setDate(d.getDate() + offset);
  const p = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 매일 변동 지출 dailySpend씩 줄고, events의 날에 금액이 더해진다 */
function snapshot(
  mode: ForecastSnapshot['mode'],
  base: number,
  events: { day: number; amount: number }[],
  dailySpend = 20_000
): ForecastSnapshot {
  const series: number[] = [];
  let balance = base;
  for (let i = 0; i < DAYS; i += 1) {
    if (i > 0) balance -= dailySpend;
    for (const e of events) if (e.day === i) balance += e.amount;
    series.push(balance);
  }
  let lowest = 0;
  series.forEach((v, i) => {
    if (v < series[lowest]) lowest = i;
  });
  return {
    mode,
    series,
    startDate: dateAt(0),
    end: { date: dateAt(DAYS - 1), balance: series[DAYS - 1] },
    lowest: { date: dateAt(lowest), balance: series[lowest] },
  };
}

// 월급 3번(+3,200,000), 월세 3번(-800,000)
const MONTHLY = [4, 35, 66].flatMap((d) => [
  { day: d, amount: 3_200_000 },
  { day: d + 4, amount: -800_000 },
]);
const BEFORE = snapshot('balance', 1_200_000, MONTHLY);

function Interactive(props: ComponentProps<typeof ForecastProposalCard>) {
  const [status, setStatus] = useState<ProposalStatus>(props.status);
  return (
    <ForecastProposalCard
      {...props}
      status={status}
      onConfirm={() => {
        setStatus('running');
        setTimeout(() => setStatus('done'), 800);
      }}
      onCancel={() => setStatus('dismissed')}
    />
  );
}

const meta: Meta<typeof ForecastProposalCard> = {
  title: 'Cashbook/Assistant/ForecastProposalCard',
  component: ForecastProposalCard,
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
  render: (args) => <Interactive {...args} />,
  args: {
    mode: 'addPlan',
    plan: {
      name: '보너스',
      type: 'income',
      amount: 2_000_000,
      date: dateAt(20),
      category: '상여',
      icon: 'gift',
      color: '#F59E0B',
    },
    before: BEFORE,
    after: snapshot('balance', 1_200_000, [...MONTHLY, { day: 20, amount: 2_000_000 }]),
    status: 'pending',
    onConfirm: () => {},
    onCancel: () => {},
    onOpen: () => {},
  },
};
export default meta;

type Story = StoryObj<typeof ForecastProposalCard>;

/** "1월 10일에 보너스 200만원 들어와" — 반영 후 끝 잔액이 늘고, 빠듯한 날은 그대로 */
export const AddIncome: Story = {};

/** "1월 1일에 이사비 300만원 나갈 거야" — 잔액이 0 아래로 내려가 빠듯한 날이 빨갛다 */
export const AddExpenseGoesNegative: Story = {
  args: {
    plan: {
      name: '이사비',
      type: 'expense',
      amount: 3_000_000,
      date: dateAt(11),
      category: '주거',
      icon: 'house',
      color: '#6366F1',
    },
    after: snapshot('balance', 1_200_000, [...MONTHLY, { day: 11, amount: -3_000_000 }]),
  },
};

/** "제주 여행 계획 50만원으로 바꿔줘" — 바뀌는 값만 전 → 후 */
export const UpdateAmount: Story = {
  args: {
    mode: 'updatePlan',
    previousPlan: {
      name: '제주 여행',
      type: 'expense',
      amount: 300_000,
      date: dateAt(15),
      category: '여행',
      icon: 'airplane',
      color: '#0EA5E9',
    },
    plan: {
      name: '제주 여행',
      type: 'expense',
      amount: 500_000,
      date: dateAt(15),
      category: '여행',
      icon: 'airplane',
      color: '#0EA5E9',
    },
    before: snapshot('balance', 1_200_000, [...MONTHLY, { day: 15, amount: -300_000 }]),
    after: snapshot('balance', 1_200_000, [...MONTHLY, { day: 15, amount: -500_000 }]),
  },
};

/** 날짜를 옮긴다 — 끝 잔액은 그대로, 빠듯한 날만 바뀐다 */
export const UpdateDate: Story = {
  args: {
    mode: 'updatePlan',
    previousPlan: {
      name: '제주 여행',
      type: 'expense',
      amount: 500_000,
      date: dateAt(15),
      category: '여행',
      icon: 'airplane',
      color: '#0EA5E9',
    },
    plan: {
      name: '제주 여행',
      type: 'expense',
      amount: 500_000,
      date: dateAt(2),
      category: '여행',
      icon: 'airplane',
      color: '#0EA5E9',
    },
    before: snapshot('balance', 1_200_000, [...MONTHLY, { day: 15, amount: -500_000 }]),
    after: snapshot('balance', 1_200_000, [...MONTHLY, { day: 2, amount: -500_000 }]),
  },
};

/** "제주 여행 계획 지워줘" */
export const Remove: Story = {
  args: {
    mode: 'removePlan',
    plan: {
      name: '제주 여행',
      type: 'expense',
      amount: 500_000,
      date: dateAt(15),
      category: '여행',
      icon: 'airplane',
      color: '#0EA5E9',
    },
    before: snapshot('balance', 1_200_000, [...MONTHLY, { day: 15, amount: -500_000 }]),
    after: BEFORE,
  },
};

/** 잔액을 입력한 적 없는 커플 — 순변화로 보여 준다(빠듯한 날 줄 없음) */
export const AddInDeltaMode: Story = {
  args: {
    before: snapshot('delta', 0, [], 0),
    after: snapshot('delta', 0, [{ day: 20, amount: 2_000_000 }], 0),
  },
};

/** 그래프 기간(3개월) 뒤 날짜 — 숫자는 그대로, 안내만 붙는다 */
export const OutOfRange: Story = {
  args: {
    plan: {
      name: '전세 보증금',
      type: 'expense',
      amount: 50_000_000,
      date: '2027-06-30',
      category: '주거',
      icon: 'house',
      color: '#6366F1',
    },
    after: BEFORE,
    outOfRange: true,
  },
};

/** "잔액 520만원으로 맞춰줘" — 처음 맞추면 순변화 → 잔액이라 반영 후만 그린다 */
export const BalanceFirst: Story = {
  args: {
    mode: 'balance',
    plan: undefined,
    balance: { amount: 5_200_000, previous: null },
    before: snapshot('delta', 0, MONTHLY),
    after: snapshot('balance', 5_200_000, MONTHLY),
  },
};

/** 이미 입력한 잔액을 다시 입력한다 */
export const BalanceAdjust: Story = {
  args: {
    mode: 'balance',
    plan: undefined,
    balance: { amount: 900_000, previous: 1_200_000 },
    before: BEFORE,
    after: snapshot('balance', 900_000, MONTHLY),
  },
};

/** 넣은 뒤 — 반영 후만 남기고 [현금흐름 보기] */
export const Done: Story = {
  args: { status: 'done' },
};

/** 취소한 뒤 */
export const Dismissed: Story = {
  args: { status: 'dismissed' },
};

/** 긴 이름 */
export const LongName: Story = {
  args: {
    plan: {
      name: '부모님 칠순 잔치 식사 비용과 선물 준비',
      type: 'expense',
      amount: 1_250_000,
      date: dateAt(40),
      category: '경조사',
      icon: 'gift',
      color: '#EC4899',
    },
    after: snapshot('balance', 1_200_000, [...MONTHLY, { day: 40, amount: -1_250_000 }]),
  },
};
