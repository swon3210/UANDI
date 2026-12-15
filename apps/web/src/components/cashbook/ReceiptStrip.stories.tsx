import type { Meta, StoryObj } from '@storybook/react';
import { ReceiptStrip } from './ReceiptStrip';

const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const receipts = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `r${i}`,
    name: `receipt-${i + 1}.png`,
    dataUrl: pixel,
  }));

const meta: Meta<typeof ReceiptStrip> = {
  title: 'Cashbook/ReceiptStrip',
  component: ReceiptStrip,
  args: { onRemove: () => {}, testIdPrefix: 'ai-parse-receipt' },
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof ReceiptStrip>;

/** 영수증만 올린 상태 — 내역도 함께 올려 달라는 안내가 붙는다 */
export const NeedsEntries: Story = { args: { receipts: receipts(1), needsEntries: true } };

/** 내역(글·첨부)이 이미 있을 때 */
export const WithEntries: Story = { args: { receipts: receipts(1), needsEntries: false } };

/** 상한(5장)까지 올렸을 때 */
export const Full: Story = { args: { receipts: receipts(5), needsEntries: true } };
