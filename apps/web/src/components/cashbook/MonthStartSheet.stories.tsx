import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Button, Sheet } from '@uandi/ui';
import { MonthStartSheet } from './MonthStartSheet';

const meta: Meta<typeof MonthStartSheet> = {
  title: 'Cashbook/MonthStartSheet',
  component: MonthStartSheet,
  parameters: { layout: 'fullscreen' },
  args: {
    initialValue: { day: 1, shiftToBusinessDay: false },
    useKoreanHolidays: true,
    // 25일 시작 + 보정이면 기간이 해를 넘기는 날
    today: new Date(2026, 11, 29),
    onSave: async () => {},
  },
  render: function Render(args) {
    const [open, setOpen] = useState(true);
    return (
      <div className="min-h-[640px] bg-background p-4">
        <Button onClick={() => setOpen(true)}>시트 열기</Button>
        <Sheet open={open} onOpenChange={setOpen}>
          <MonthStartSheet {...args} />
        </Sheet>
      </div>
    );
  },
};

export default meta;
type Story = StoryObj<typeof MonthStartSheet>;

/** 처음 여는 상태 — 매월 1일. 날짜와 스위치를 바꾸면 「지금 기간」이 바로 바뀐다 */
export const Default: Story = {};

/** 25일 + 쉬는 날 보정 — 성탄절이라 24일로 당겨지고, 이름은 2027년 1월 */
export const PaydayShifted: Story = {
  args: { initialValue: { day: 25, shiftToBusinessDay: true } },
};

/** 말일 시작 */
export const LastDay: Story = {
  args: { initialValue: { day: 'last', shiftToBusinessDay: false } },
};

/** 원화가 아닌 가계부 — 주말만 쉬는 날로 보고 안내 문구도 다르다. 성탄절(금)은 당기지 않는다 */
export const NotKrw: Story = {
  args: { initialValue: { day: 25, shiftToBusinessDay: true }, useKoreanHolidays: false },
};

/** 저장 중 — 입력과 버튼이 잠긴다 */
export const Saving: Story = {
  args: { onSave: () => new Promise<void>(() => {}) },
  // 시트는 body 로 포털된다. 저장을 눌러 "저장 중" 상태로 만든다
  play: async ({ canvasElement }) => {
    canvasElement.ownerDocument
      .querySelector<HTMLButtonElement>('[data-testid="month-start-save"]')
      ?.click();
  },
};
