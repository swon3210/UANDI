import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import type { CurrencyCode } from '@uandi/cashbook-core/utils/money';
import { Sheet } from '../../components/sheet';
import { Button } from '../../components/button';
import { CurrencyPickerSheet } from './CurrencyPickerSheet';

const meta: Meta<typeof CurrencyPickerSheet> = {
  title: 'Inner/CurrencyPickerSheet',
  component: CurrencyPickerSheet,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          '가계부 통화 선택 시트. 영어 화면에서 새 커플을 만들 때와 가계부 설정(내역이 없을 때)에서 연다. 통화 이름은 표시 언어에 맞춰 Intl.DisplayNames 로 보여 준다(툴바 Locale 로 확인).',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CurrencyPickerSheet>;

function Harness({ initial, isPending = false }: { initial: CurrencyCode; isPending?: boolean }) {
  const [open, setOpen] = useState(true);
  const [chosen, setChosen] = useState<CurrencyCode | null>(null);
  return (
    <div className="min-h-[640px] bg-background p-4">
      <Button onClick={() => setOpen(true)}>통화 선택 열기</Button>
      {chosen ? <p className="mt-4 text-sm text-muted-foreground">고른 통화: {chosen}</p> : null}
      <Sheet open={open} onOpenChange={setOpen}>
        <CurrencyPickerSheet
          initialCurrency={initial}
          isPending={isPending}
          onConfirm={(c) => {
            setChosen(c);
            setOpen(false);
          }}
        />
      </Sheet>
    </div>
  );
}

export const DefaultKrw: Story = {
  name: '기본 — KRW 선택됨',
  render: () => <Harness initial="KRW" />,
};

export const DefaultUsd: Story = {
  name: '영어 화면 기본 — USD 선택됨',
  render: () => <Harness initial="USD" />,
};

export const Saving: Story = {
  name: '저장 중',
  render: () => <Harness initial="EUR" isPending />,
};
