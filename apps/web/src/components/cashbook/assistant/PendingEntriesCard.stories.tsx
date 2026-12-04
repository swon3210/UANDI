import type { Meta, StoryObj } from '@storybook/react';
import { PendingEntriesCard } from './PendingEntriesCard';

const meta: Meta<typeof PendingEntriesCard> = {
  title: 'Cashbook/Assistant/PendingEntriesCard',
  component: PendingEntriesCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof PendingEntriesCard>;

/** 한 건을 적는 중 */
export const WritingOne: Story = { args: { pending: { kind: 'writing', rows: 1 } } };

/** 여러 건을 한 번에 적는 중 */
export const WritingMany: Story = { args: { pending: { kind: 'writing', rows: 3 } } };

/** 줄 수의 상한(5줄) */
export const WritingMax: Story = { args: { pending: { kind: 'writing', rows: 5 } } };

/** 사진을 막 보냈다 — 아직 한 장도 읽지 못했다 */
export const ReadingStarted: Story = {
  args: { pending: { kind: 'reading' }, progress: { done: 0, total: 4, unit: 'photo' } },
};

/** 네 장 중 두 장을 읽었다 */
export const ReadingHalfway: Story = {
  args: { pending: { kind: 'reading' }, progress: { done: 2, total: 4, unit: 'photo' } },
};

/** 한 장뿐이면 진행 막대를 그리지 않는다 */
export const ReadingSingle: Story = {
  args: { pending: { kind: 'reading' }, progress: { done: 0, total: 1, unit: 'photo' } },
};

/** PDF 여러 쪽 */
export const ReadingPdfPages: Story = {
  args: { pending: { kind: 'reading' }, progress: { done: 5, total: 12, unit: 'page' } },
};
