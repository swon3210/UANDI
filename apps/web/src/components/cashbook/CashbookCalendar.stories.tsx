import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Timestamp } from 'firebase/firestore';
import type { CashbookCategory, CashbookEntry } from '@/types';
import { buildCalendarDays } from '@/utils/cashbook-calendar';
import { buildEntryCategoryMap } from '@/utils/entry-category';
import { CashbookCalendar } from './CashbookCalendar';
import type { PredictionPromptView } from './PredictionPromptBox';

// ── 달력 스토리 공용 목 데이터 ──
// 다른 달력 스토리도 여기서 가져다 쓴다. 한글 데이터가 들어 있어 스토리 파일 안에 둔다
// (scripts/check-hardcoded-korean.mjs 는 *.stories.tsx 를 검사하지 않는다). meta.excludeStories 로 스토리 목록에서는 뺀다.

/** 2026년 12월 (1일이 화요일) */
export const DEC_2026 = { start: new Date(2026, 11, 1), end: new Date(2026, 11, 31) };
/** 2026년 8월 (1일이 토요일 → 6주짜리 격자) */
export const AUG_2026 = { start: new Date(2026, 7, 1), end: new Date(2026, 7, 31) };

const at = (date: Date) => Timestamp.fromDate(date);
let seq = 0;

export function makeEntry(date: Date, overrides: Partial<CashbookEntry> = {}): CashbookEntry {
  seq += 1;
  return {
    id: `entry-${seq}`,
    coupleId: 'c1',
    createdBy: 'u1',
    type: 'expense',
    amount: 12000,
    category: '식비',
    description: '',
    date: at(date),
    createdAt: at(date),
    ...overrides,
  };
}

function makeCategory(
  name: string,
  icon: string,
  color: string,
  group: CashbookCategory['group'] = 'expense'
): CashbookCategory {
  return {
    id: `cat-${name}`,
    coupleId: 'c1',
    group,
    subGroup: group === 'income' ? 'regular_income' : 'variable_common',
    name,
    icon,
    color,
    isDefault: true,
    sortOrder: 0,
    parentCategoryId: null,
    description: '',
    examples: [],
    createdAt: at(DEC_2026.start),
  };
}

export const CATEGORY_MAP = buildEntryCategoryMap([
  makeCategory('식비', 'bowl_food', '#FF7043'),
  makeCategory('교통', 'bus', '#5C6BC0'),
  makeCategory('월세', 'house', '#8D6E63'),
  { ...makeCategory('적금', 'piggy_bank', '#5C6BC0'), subGroup: 'saving' },
  makeCategory('정기급여', 'wallet', '#4CAF86', 'income'),
]);

const dec = (day: number) => new Date(2026, 11, day, 12);

export const DEC_ENTRIES: CashbookEntry[] = [
  makeEntry(dec(1), { amount: 12000, description: '점심' }),
  makeEntry(dec(3), { amount: 45000, category: '교통', description: '주유' }),
  makeEntry(dec(4), { amount: 8000, description: '커피' }),
  makeEntry(dec(5), { type: 'income', amount: 3200000, category: '정기급여' }),
  makeEntry(dec(5), { amount: 62000, description: '장보기' }),
  makeEntry(dec(7), { amount: 35500, description: '마트' }),
  makeEntry(dec(7), { amount: 4500, description: '편의점' }),
];

export const RENT_PROMPT: PredictionPromptView = {
  id: 'recurrence-rent',
  type: 'expense',
  amount: 700000,
  category: '월세',
  description: '',
  source: 'calendar',
  date: dec(25),
  recurrenceLabel: '매월 25일',
  kind: 'recurrence',
};

export const DEC_PROMPTS = new Map<string, PredictionPromptView[]>([['2026-12-25', [RENT_PROMPT]]]);

export const DEC_DAYS = buildCalendarDays(DEC_2026.start, DEC_2026.end, DEC_ENTRIES, DEC_PROMPTS);
/** 저축·투자가 섞인 달: 5일은 월급·장보기·적금이 한 칸에, 10일은 적금만 */
export const DEC_SAVING_DAYS = buildCalendarDays(
  DEC_2026.start,
  DEC_2026.end,
  [
    ...DEC_ENTRIES,
    makeEntry(dec(5), { amount: 1500000, category: '적금', description: '정기적금' }),
    makeEntry(dec(10), { amount: 500000, category: '적금', description: '자유적금' }),
  ],
  DEC_PROMPTS,
  (entry) => entry.category === '적금'
);
export const savingDayOf = (key: string) => DEC_SAVING_DAYS.find((d) => d.key === key)!;
export const dayOf = (key: string) => DEC_DAYS.find((d) => d.key === key)!;

const meta: Meta<typeof CashbookCalendar> = {
  title: 'Cashbook/Calendar/CashbookCalendar',
  component: CashbookCalendar,
  // 아래 목 데이터 export 는 스토리가 아니다
  excludeStories: /^([A-Z0-9_]+|makeEntry|dayOf|savingDayOf)$/,
  parameters: { layout: 'padded' },
  args: { todayKey: '2026-12-07', selectedKey: '2026-12-07', onSelect: () => {} },
  decorators: [
    (Story) => (
      <div className="mx-auto w-[416px]">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof CashbookCalendar>;

/** 보통 달 — 지출·수입이 섞여 있고 25일에 예정된 고정지출(점) */
export const Default: Story = { args: { days: DEC_DAYS } };

/** 저축·투자가 있는 달 — 지출과 다른 색으로 따로 보인다 */
export const WithSaving: Story = { args: { days: DEC_SAVING_DAYS } };

/** 날짜를 눌러 선택을 옮겨 볼 수 있는 버전 */
export const Interactive: Story = {
  args: { days: DEC_DAYS },
  render: function Render(args) {
    const [selected, setSelected] = useState<string | null>(args.selectedKey);
    return <CashbookCalendar {...args} selectedKey={selected} onSelect={setSelected} />;
  },
};

/** 내역이 하나도 없는 달 — 격자는 그대로 그린다 */
export const EmptyMonth: Story = {
  args: { days: buildCalendarDays(DEC_2026.start, DEC_2026.end, [], new Map()) },
};

/** 1일이 토요일이라 6주가 되는 달. 오늘·선택이 없는 지난 달 */
export const SixWeeks: Story = {
  args: {
    days: buildCalendarDays(
      AUG_2026.start,
      AUG_2026.end,
      [makeEntry(new Date(2026, 7, 1, 12), { amount: 30000 })],
      new Map()
    ),
    selectedKey: null,
  },
};

/** 두 달에 걸친 기간(2026-12-24 ~ 2027-01-24) — 첫 칸과 1월 1일에 달을 함께 적는다. 폭 360px 화면 */
export const AcrossMonths: Story = {
  args: {
    days: buildCalendarDays(
      new Date(2026, 11, 24),
      new Date(2027, 0, 24),
      [
        makeEntry(new Date(2026, 11, 24, 12), { type: 'income', amount: 3200000 }),
        makeEntry(new Date(2026, 11, 24, 12), { amount: 62000 }),
        makeEntry(new Date(2026, 11, 29, 12), { amount: 8000 }),
        makeEntry(new Date(2027, 0, 1, 12), { amount: 45000 }),
      ],
      new Map()
    ),
    todayKey: '2026-12-29',
    selectedKey: '2026-12-29',
  },
  decorators: [
    (Story) => (
      <div className="w-[328px]">
        <Story />
      </div>
    ),
  ],
};

/** 큰 금액 — 좁은 칸(폭 360px 화면)에서 넘치지 않는지 확인 */
export const LargeAmounts: Story = {
  args: {
    days: buildCalendarDays(
      DEC_2026.start,
      DEC_2026.end,
      [
        makeEntry(new Date(2026, 11, 2, 12), { amount: 12345000 }),
        makeEntry(new Date(2026, 11, 2, 12), { type: 'income', amount: 9876500 }),
        makeEntry(new Date(2026, 11, 9, 12), { amount: 123456000 }),
        makeEntry(new Date(2026, 11, 10, 12), { amount: 999900 }),
      ],
      new Map()
    ),
  },
  decorators: [
    (Story) => (
      <div className="w-[328px]">
        <Story />
      </div>
    ),
  ],
};
