import type { Meta, StoryObj } from '@storybook/react';
import { Sheet } from '@uandi/ui';
import { ForecastDateSheet } from './ForecastDateSheet';
import { BASE_INPUT, SHORT_INPUT, makeForecast } from './ForecastSummaryCard.stories';

const meta: Meta<typeof ForecastDateSheet> = {
  title: 'Cashbook/Forecast/DateSheet',
  component: ForecastDateSheet,
  parameters: { layout: 'fullscreen' },
  args: {
    forecast: makeForecast(),
    initialKey: '2027-01-15',
    onSelect: () => {},
    onDone: () => {},
  },
  decorators: [
    (Story) => (
      <Sheet open>
        <Story />
      </Sheet>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ForecastDateSheet>;

/** 기본 — 날짜를 누르면 위의 금액이 바로 바뀐다 */
export const Default: Story = {};

/** 그날 잔액이 모자란다 */
export const Short: Story = {
  args: { forecast: makeForecast(SHORT_INPUT), initialKey: '2027-01-10' },
};

/** 정기 수입이 없으면 급여 전날 바로가기가 없다 */
export const NoPayday: Story = {
  args: {
    forecast: makeForecast({
      occurrences: BASE_INPUT.occurrences.filter((o) => o.type === 'expense'),
    }),
  },
};

/** 잔액을 넣기 전 — 오늘부터 늘고 준 양 */
export const Delta: Story = {
  args: { forecast: makeForecast({ anchor: null }) },
};

/** 고를 수 있는 마지막 달 — 기간 뒤 날짜와 다음 달 버튼은 눌리지 않는다 */
export const LastMonth: Story = {
  args: { initialKey: '2027-12-20' },
};
