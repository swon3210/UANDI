import type { Meta, StoryObj } from '@storybook/react';
import { IncomeExpenseMeter } from './IncomeExpenseMeter';

const meta: Meta<typeof IncomeExpenseMeter> = {
  title: 'Dashboard/IncomeExpenseMeter',
  component: IncomeExpenseMeter,
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <div className="w-[360px] rounded-xl border border-border bg-card p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof IncomeExpenseMeter>;

export const UnderIncome: Story = {
  args: { income: 3_200_000, expense: 2_100_000 },
};

export const NearlyFull: Story = {
  args: { income: 3_200_000, expense: 3_050_000 },
};

export const OverIncome: Story = {
  args: { income: 2_500_000, expense: 3_380_000 },
};

/** 지출만 있을 때(월급날 전 등) — 게이지 없이 지출 합계를 크게, 수입은 0원 한 줄만 */
export const NoIncome: Story = {
  args: { income: 0, expense: 420_000 },
};

/** 지출만 있고 금액이 클 때 — 큰 숫자가 카드 폭을 넘지 않는지 */
export const NoIncomeLargeAmount: Story = {
  args: { income: 0, expense: 1_234_567_890 },
};

/** 지출이 수입의 정확히 5배(500%) — 여기까지는 게이지를 유지한다 */
export const OverIncomeAtLimit: Story = {
  args: { income: 100_000, expense: 500_000 },
};

/** 소액 수입만 있고 지출이 그 5배를 넘을 때 — 2182% 대신 수입 0원과 같은 요약으로 접는다 */
export const TinyIncome: Story = {
  args: { income: 22_000, expense: 480_086 },
};

export const NoExpense: Story = {
  args: { income: 3_200_000, expense: 0 },
};

export const Empty: Story = {
  args: { income: 0, expense: 0 },
};

/** 월급 전: 소액 수입만 잡혀 요약으로 접힌 모습 + 이번 달 예정 고정 수입 */
export const TinyIncomeWithUpcoming: Story = {
  args: { income: 22_000, expense: 1_979_600, upcomingIncome: 3_200_000 },
};

/** 수입 0원 + 예정 고정 수입 */
export const NoIncomeWithUpcoming: Story = {
  args: { income: 0, expense: 420_000, upcomingIncome: 3_000_000 },
};

/** 게이지 모습에서도 수입 칸 아래에 예정분을 덧붙인다 (비율은 실제 수입 기준 그대로) */
export const GaugeWithUpcoming: Story = {
  args: { income: 2_800_000, expense: 2_100_000, upcomingIncome: 3_000_000 },
};
