import type { Meta, StoryObj } from '@storybook/react';
import { Sheet } from '@uandi/ui';
import { DuplicateCompareSheet } from './DuplicateCompareSheet';

const meta: Meta<typeof DuplicateCompareSheet> = {
  title: 'Cashbook/DuplicateCompareSheet',
  component: DuplicateCompareSheet,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <Sheet open>
        <Story />
      </Sheet>
    ),
  ],
  args: {
    selected: false,
    onInclude: () => {},
    onExclude: () => {},
    onClose: () => {},
  },
};

export default meta;
type Story = StoryObj<typeof DuplicateCompareSheet>;

/** 이미 기록된 내역과 같은 날·같은 금액 → 기본 제외 */
export const Existing: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 5500,
      category: '식비',
      description: '스타벅스 아메리카노',
      date: '2026-12-02',
    },
    match: {
      kind: 'existing',
      existingId: 'e1',
      existingDate: '2026-12-02',
      matchedDescription: '스타벅스',
      matchedCategory: '카페',
    },
  },
};

/** 하루 차이·같은 금액이지만 설명이 다름 → 추가 대상에 둔 채 확인만 */
export const Similar: Story = {
  args: {
    selected: true,
    entry: {
      type: 'expense',
      amount: 10600,
      category: '식비',
      description: '지에스(GS)25 S9증미역점',
      date: '2026-10-29',
    },
    match: {
      kind: 'similar',
      existingId: 'e2',
      existingDate: '2026-10-28',
      matchedDescription: '우버택시_법인_4',
      matchedCategory: '교통',
    },
  },
};

/** 카드 명세서 PDF: 다른 쪽에 같은 거래가 다시 적힘 */
export const BatchFromStatement: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 1569993,
      category: '교육',
      description: 'CFA INSTITUTE 수업료',
      date: '2026-10-12',
    },
    match: {
      kind: 'batch',
      existingDate: '2026-10-12',
      matchedDescription: 'CFA INSTITUTE',
      matchedSourceIndex: 1,
      matchedCategory: '교육',
    },
  },
};

/** 긴 설명도 자르지 않고 줄바꿈한다 */
export const LongDescriptions: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 104610,
      category: '주거/관리비',
      description: '아파트관리비_09월가양9-2단지 관리사무소 자동이체 납부분',
      date: '2026-10-22',
    },
    match: {
      kind: 'existing',
      existingId: 'e3',
      existingDate: '2026-10-22',
      matchedDescription: '가양9단지아파트 관리비 9월분 (전기·수도·난방 포함, 자동이체)',
      matchedCategory: '주거/관리비',
    },
  },
};

/** 기존 내역에 메모가 없고 카테고리도 모르는 경우 */
export const NoMemo: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '김밥천국',
      date: '2026-12-02',
    },
    match: {
      kind: 'existing',
      existingId: 'e4',
      existingDate: '2026-12-02',
      matchedDescription: '',
    },
  },
};

/** 지난 카드(읽기 전용) — 닫기만 */
export const ReadOnly: Story = {
  args: { ...Existing.args, readOnly: true },
};
