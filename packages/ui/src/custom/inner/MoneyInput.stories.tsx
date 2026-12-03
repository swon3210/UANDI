import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import type { CurrencyCode } from '@uandi/cashbook-core/utils/money';
import { MoneyInput } from './MoneyInput';

const meta: Meta<typeof MoneyInput> = {
  title: 'Inner/MoneyInput',
  component: MoneyInput,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          '금액 입력. 화면엔 주 단위(12.5)를 보여 주고 값은 커플 통화의 최소 단위 정수(1250)로 내보낸다. KRW 는 기호 없이 숫자만(기존 화면과 동일), 그 외 통화는 앞에 기호를 붙이고 소수 자릿수까지만 받는다.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof MoneyInput>;

function Harness({
  currency,
  initial,
  allowNegative,
}: {
  currency: CurrencyCode;
  initial?: number;
  allowNegative?: boolean;
}) {
  const [value, setValue] = useState<number | undefined>(initial);
  return (
    <div className="w-72 space-y-2">
      <MoneyInput
        currency={currency}
        value={value}
        onValueChange={setValue}
        allowNegative={allowNegative}
        placeholder="0"
        className="text-right text-lg font-semibold"
      />
      <p className="text-xs text-muted-foreground">
        저장값(최소 단위): <code>{value === undefined ? 'undefined' : value}</code>
      </p>
    </div>
  );
}

export const Krw: Story = {
  name: 'KRW — 기호 없음, 정수만',
  render: () => <Harness currency="KRW" initial={45000} />,
};

export const Usd: Story = {
  name: 'USD — $ 기호, 소수 2자리',
  render: () => <Harness currency="USD" initial={1250} />,
};

export const Jpy: Story = {
  name: 'JPY — 소수 없음',
  render: () => <Harness currency="JPY" initial={1200} />,
};

export const Empty: Story = {
  name: '빈 값',
  render: () => <Harness currency="EUR" />,
};

export const Negative: Story = {
  name: '음수 허용(잔액)',
  render: () => <Harness currency="USD" initial={-50000} allowNegative />,
};

export const LargeAmount: Story = {
  name: '큰 금액',
  render: () => <Harness currency="USD" initial={123456789} />,
};
