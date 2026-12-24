import type { Meta, StoryObj } from '@storybook/react';
import {
  buildForecast,
  type Forecast,
  type ForecastInput,
  type ForecastInputEntry,
} from '@/utils/forecast';
import type { ForecastItemView } from './ForecastUpcomingList';
import { ForecastSummaryCard } from './ForecastSummaryCard';

// ── 현금흐름 스토리 공용 목 데이터 ──
// 한글 데이터라 일반 .ts에 두면 하드코딩 검사에 걸린다(scripts/check-hardcoded-korean.mjs는 *.stories.tsx를 검사하지 않는다).
// meta.excludeStories로 스토리 목록에서는 뺀다. 다른 Forecast*.stories.tsx가 여기서 가져다 쓴다.

export const TODAY = new Date(2026, 11, 21, 10);
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

const plan = (
  id: string,
  date: Date,
  type: 'income' | 'expense',
  amount: number,
  description: string,
  category: string
): ForecastInputEntry => ({ id, date, type, amount, description, category });

const occ = (
  categoryId: string,
  categoryName: string,
  type: 'income' | 'expense',
  amount: number,
  dates: Date[],
  note: string
) => dates.map((date) => ({ categoryId, categoryName, type, amount, date, note }));

export const BASE_INPUT: ForecastInput = {
  today: TODAY,
  anchor: { amount: 1_820_000, date: at(2026, 12, 18) },
  entries: [plan('e1', at(2026, 12, 24), 'expense', 89_000, '크리스마스 케이크', '식비')],
  plans: [
    plan('p1', at(2027, 1, 15), 'expense', 1_500_000, '제주 여행', '여행'),
    plan('p2', at(2027, 2, 10), 'income', 2_000_000, '연말 보너스', '상여'),
  ],
  occurrences: [
    ...occ(
      'salary',
      '정기급여',
      'income',
      3_200_000,
      [at(2026, 12, 25), at(2027, 1, 25), at(2027, 2, 25)],
      '매월 25일'
    ),
    ...occ(
      'rent',
      '월세',
      'expense',
      550_000,
      [at(2027, 1, 2), at(2027, 2, 2), at(2027, 3, 2)],
      '매월 2일'
    ),
    ...occ(
      'phone',
      '통신비',
      'expense',
      98_000,
      [at(2026, 12, 28), at(2027, 1, 28), at(2027, 2, 28)],
      '매월 28일'
    ),
  ],
  variable: {
    basis: 'budget',
    spentThisMonth: 1_100_000,
    byMonth: {
      '2026-12': 1_600_000,
      '2027-01': 1_600_000,
      '2027-02': 1_600_000,
      '2027-03': 1_600_000,
    },
  },
};

export function makeForecast(over: Partial<ForecastInput> = {}): Forecast {
  return buildForecast({ ...BASE_INPUT, ...over });
}

/** 잔액이 0 아래로 내려가는 경우 — 여행비가 월급보다 먼저 나간다. */
export const SHORT_INPUT: Partial<ForecastInput> = {
  anchor: { amount: 420_000, date: at(2026, 12, 20) },
  plans: [plan('p1', at(2027, 1, 5), 'expense', 2_400_000, '이사 보증금 잔금', '주거')],
};

const ICONS: Record<string, { icon: string; color: string }> = {
  정기급여: { icon: 'wallet', color: '#4CAF86' },
  월세: { icon: 'house', color: '#D8635A' },
  통신비: { icon: 'lightbulb', color: '#908B85' },
  여행: { icon: 'airplane', color: '#5C6BC0' },
  상여: { icon: 'gift', color: '#4CAF86' },
  식비: { icon: 'fork_knife', color: '#E8837A' },
};

export function withIcons(items: Forecast['items']): ForecastItemView[] {
  return items.map((it) => ({ ...it, ...ICONS[it.category] }));
}

// ── 결론 카드 스토리 ──

const meta: Meta<typeof ForecastSummaryCard> = {
  title: 'Cashbook/Forecast/SummaryCard',
  component: ForecastSummaryCard,
  excludeStories: /^([A-Z0-9_]+|makeForecast|withIcons)$/,
  args: { today: TODAY, onBalanceClick: () => {} },
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ForecastSummaryCard>;

/** 잔액 모드 — 오늘 잔액, 기간 끝 잔액, 가장 빠듯한 날 */
export const Balance: Story = {
  args: { forecast: makeForecast() },
};

/** 여행비가 먼저 나가 잔액이 모자라는 날이 생긴다 */
export const LowestShort: Story = {
  args: { forecast: makeForecast(SHORT_INPUT) },
};

/** 기간 끝에도 모자란다 */
export const EndShort: Story = {
  args: {
    forecast: makeForecast({
      ...SHORT_INPUT,
      occurrences: BASE_INPUT.occurrences.filter((o) => o.type === 'expense'),
      plans: [],
    }),
  },
};

/** 잔액 없이 — 순변화가 늘어난다 */
export const DeltaUp: Story = {
  args: { forecast: makeForecast({ anchor: null }) },
};

/** 잔액 없이 — 순변화가 줄어든다 */
export const DeltaDown: Story = {
  args: {
    forecast: makeForecast({
      anchor: null,
      occurrences: BASE_INPUT.occurrences.filter((o) => o.type === 'expense'),
    }),
  },
};

/** 실제 잔액을 입력한 지 60일이 넘었다 */
export const Stale: Story = {
  args: { forecast: makeForecast({ anchor: { amount: 3_000_000, date: at(2026, 9, 30) } }) },
};

/** 앞으로 줄어들 일이 없어 최저점이 오늘 — 최저점 줄을 그리지 않는다 */
export const LowestIsToday: Story = {
  args: {
    forecast: makeForecast({
      occurrences: BASE_INPUT.occurrences.filter((o) => o.type === 'income'),
      plans: [],
      entries: [],
      variable: { basis: 'none', byMonth: {}, spentThisMonth: 0 },
    }),
  },
};
