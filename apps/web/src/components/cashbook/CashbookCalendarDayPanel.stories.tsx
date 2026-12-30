import type { Meta, StoryObj } from '@storybook/react';
import { CashbookCalendarDayPanel } from './CashbookCalendarDayPanel';
import { CATEGORY_MAP, dayOf, savingDayOf } from './CashbookCalendar.stories';

const noop = () => {};

const meta: Meta<typeof CashbookCalendarDayPanel> = {
  title: 'Cashbook/Calendar/CashbookCalendarDayPanel',
  component: CashbookCalendarDayPanel,
  parameters: { layout: 'padded' },
  args: {
    categories: CATEGORY_MAP,
    onEntryClick: noop,
    onAdd: noop,
    onPromptConfirm: noop,
    onPromptReject: noop,
    onPromptEdit: noop,
  },
  decorators: [
    (Story) => (
      <div className="mx-auto w-[416px]">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof CashbookCalendarDayPanel>;

/** 지출 여러 건 */
export const WithEntries: Story = { args: { day: dayOf('2026-12-07') } };
/** 수입과 지출이 같이 있는 날 — 머리글에 둘 다 표시 */
export const IncomeAndExpense: Story = { args: { day: dayOf('2026-12-05') } };
/** 수입·지출·모은 돈이 모두 있는 날 */
export const WithSaving: Story = { args: { day: savingDayOf('2026-12-05') } };
/** 내역이 없는 날 — 한 줄 안내와 추가 버튼만 */
export const EmptyDay: Story = { args: { day: dayOf('2026-12-10') } };
/** 예정된 고정지출만 있는 날 */
export const UpcomingOnly: Story = { args: { day: dayOf('2026-12-25') } };
/** 선택한 날이 없을 때(내역이 없는 지난 달) */
export const NoSelection: Story = { args: { day: null } };
