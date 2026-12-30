import type { Meta, StoryObj } from '@storybook/react';
import { CashbookCalendarDay } from './CashbookCalendarDay';
import { dayOf, savingDayOf } from './CashbookCalendar.stories';

const meta: Meta<typeof CashbookCalendarDay> = {
  title: 'Cashbook/Calendar/CashbookCalendarDay',
  component: CashbookCalendarDay,
  args: { isToday: false, isSelected: false, onSelect: () => {} },
  decorators: [
    (Story) => (
      <div className="w-[56px]">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof CashbookCalendarDay>;

export const ExpenseOnly: Story = { args: { day: dayOf('2026-12-03') } };
export const IncomeAndExpense: Story = { args: { day: dayOf('2026-12-05') } };
export const SavingOnly: Story = { args: { day: savingDayOf('2026-12-10') } };
/** 지출·모은 돈·수입 세 줄이 다 있는 날 — 칸이 늘어나는지 */
export const AllThree: Story = { args: { day: savingDayOf('2026-12-05') } };
export const NoEntries: Story = { args: { day: dayOf('2026-12-10') } };
/** 예정된 수입/지출이 있는 날 — 오른쪽 위 점 */
export const Upcoming: Story = { args: { day: dayOf('2026-12-25') } };
export const Today: Story = { args: { day: dayOf('2026-12-07'), isToday: true } };
export const Selected: Story = { args: { day: dayOf('2026-12-03'), isSelected: true } };
export const TodaySelected: Story = {
  args: { day: dayOf('2026-12-07'), isToday: true, isSelected: true },
};
