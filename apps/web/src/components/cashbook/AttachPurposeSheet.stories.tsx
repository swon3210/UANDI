import type { Meta, StoryObj } from '@storybook/react';
import { Sheet } from '@uandi/ui';
import { AttachPurposeSheet } from './AttachPurposeSheet';

const meta: Meta<typeof AttachPurposeSheet> = {
  title: 'Cashbook/AttachPurposeSheet',
  component: AttachPurposeSheet,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <Sheet open>
        <Story />
      </Sheet>
    ),
  ],
  args: { receiptMax: 5, onPick: () => {} },
};

export default meta;
type Story = StoryObj<typeof AttachPurposeSheet>;

export const Default: Story = {};

/** 나눌 영수증을 이미 5장 올렸다 — 더 받을 수 없다 */
export const ReceiptFull: Story = { args: { receiptDisabled: true } };

/** 내역을 읽을 첨부가 상한에 닿았다 */
export const EntriesFull: Story = { args: { entriesDisabled: true } };
