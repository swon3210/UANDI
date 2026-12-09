import type { Meta, StoryObj } from '@storybook/react';
import { BudgetProgress } from './BudgetProgress';

const meta: Meta<typeof BudgetProgress> = {
  title: 'Dashboard/BudgetProgress',
  component: BudgetProgress,
  parameters: { layout: 'centered' },
  decorators: [
    // 실제 화면처럼 지출 합계 카드 아래 칸에 넣어 본다
    (Story) => (
      <div className="w-[360px] rounded-xl border border-border bg-card">
        <div className="px-4 py-3">
          <div className="text-xs text-muted-foreground">지출 합계</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-expense">930,000원</div>
        </div>
        <div className="border-t border-border px-4 py-3">
          <Story />
        </div>
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof BudgetProgress>;

const EDIT_HREF = '/inner/cashbook/plan/annual/items?group=expense';

const ROWS = [
  { name: '식비', budget: 500_000, spent: 420_000, editHref: EDIT_HREF },
  { name: '교통', budget: 100_000, spent: 55_000, editHref: EDIT_HREF },
  { name: '여가', budget: 300_000, spent: 120_000, editHref: EDIT_HREF },
];

/** 이번 달, 예산 안 — 오늘 위치 눈금보다 덜 썼다 */
export const OnTrack: Story = {
  args: {
    budget: 1_500_000,
    spent: 595_000,
    unbudgetedSpent: 0,
    paceRatio: 0.55,
    dailyAllowance: 21_000,
    rows: ROWS,
  },
};

/** 오늘 위치보다 앞서 쓰는 중 — 색은 그대로, 눈금과의 거리로 읽는다 */
export const AheadOfPace: Story = {
  args: {
    budget: 1_500_000,
    spent: 1_290_000,
    unbudgetedSpent: 0,
    paceRatio: 0.4,
    dailyAllowance: 6_000,
    rows: [
      { name: '식비', budget: 500_000, spent: 480_000 },
      { name: '쇼핑', budget: 300_000, spent: 260_000 },
      { name: '여가', budget: 300_000, spent: 250_000 },
    ],
  },
};

/** 예산을 넘겼다 — 하루 쓸 수 있는 돈은 없다 */
export const OverBudget: Story = {
  args: {
    budget: 900_000,
    spent: 980_000,
    unbudgetedSpent: 0,
    paceRatio: 0.8,
    dailyAllowance: null,
    rows: [
      { name: '쇼핑', budget: 150_000, spent: 180_000 },
      { name: '식비', budget: 500_000, spent: 520_000 },
      { name: '교통', budget: 250_000, spent: 280_000 },
    ],
  },
};

/** 카테고리가 하나뿐 — 펼칠 내용이 요약과 같아 '카테고리별 보기'가 없다 */
export const SingleCategory: Story = {
  args: {
    budget: 600_000,
    spent: 200_000,
    unbudgetedSpent: 0,
    paceRatio: 0.3,
    dailyAllowance: 19_000,
    rows: [{ name: '식비', budget: 600_000, spent: 200_000 }],
  },
};

/** 예산을 세우지 않은 카테고리에도 지출이 있다 — 펼치면 맨 아래 한 줄 */
export const WithUnbudgetedSpending: Story = {
  args: {
    budget: 600_000,
    spent: 200_000,
    unbudgetedSpent: 60_000,
    paceRatio: 0.3,
    dailyAllowance: 19_000,
    rows: [{ name: '식비', budget: 600_000, spent: 200_000 }],
  },
};

/** 카테고리가 여럿 — 기본은 접혀 있고, 넘은 카테고리 수만 버튼 옆에 알린다 */
export const ManyCategories: Story = {
  args: {
    budget: 2_450_000,
    spent: 1_410_000,
    unbudgetedSpent: 35_000,
    paceRatio: 0.6,
    dailyAllowance: 32_000,
    rows: [
      { name: '쇼핑', budget: 150_000, spent: 180_000 },
      { name: '교통', budget: 100_000, spent: 95_000 },
      { name: '식비', budget: 500_000, spent: 420_000 },
      { name: '월세', budget: 1_000_000, spent: 600_000 },
      { name: '여가', budget: 300_000, spent: 115_000 },
      { name: '경조사', budget: 400_000, spent: 0 },
    ],
  },
};

/** 지난 달 — 눈금·하루 금액 없이 결과만 */
export const PastMonthUnder: Story = {
  args: {
    budget: 1_500_000,
    spent: 1_420_000,
    unbudgetedSpent: 0,
    paceRatio: null,
    dailyAllowance: null,
    rows: ROWS,
  },
};

export const PastMonthOver: Story = {
  args: {
    budget: 1_500_000,
    spent: 1_630_000,
    unbudgetedSpent: 40_000,
    paceRatio: null,
    dailyAllowance: null,
    rows: [
      { name: '식비', budget: 500_000, spent: 640_000 },
      { name: '여가', budget: 300_000, spent: 310_000 },
      { name: '교통', budget: 100_000, spent: 80_000 },
    ],
  },
};

/** 아직 아무것도 안 쓴 달 */
export const NothingSpent: Story = {
  args: {
    budget: 1_500_000,
    spent: 0,
    unbudgetedSpent: 0,
    paceRatio: 0.03,
    dailyAllowance: 50_000,
    rows: [
      { name: '식비', budget: 500_000, spent: 0 },
      { name: '여가', budget: 300_000, spent: 0 },
    ],
  },
};

/** 긴 카테고리 이름과 큰 금액 — 줄이 넘치지 않는지 */
export const LongNamesLargeAmounts: Story = {
  args: {
    budget: 123_456_789,
    spent: 98_765_432,
    unbudgetedSpent: 12_345_678,
    paceRatio: 0.5,
    dailyAllowance: 1_234_567,
    rows: [
      { name: '양가 부모님 용돈과 명절 선물 그리고 경조사비', budget: 3_000_000, spent: 4_500_000 },
      { name: '식비', budget: 500_000, spent: 420_000 },
    ],
  },
};
