import type { Meta, StoryObj } from '@storybook/react';
import { AiSettingsProposalCard } from './AiSettingsProposalCard';

const meta: Meta<typeof AiSettingsProposalCard> = {
  title: 'Cashbook/Assistant/AiSettingsProposalCard',
  component: AiSettingsProposalCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    status: 'pending',
    onConfirm: () => console.log('confirm'),
    onCancel: () => console.log('cancel'),
  },
};
export default meta;

type Story = StoryObj<typeof AiSettingsProposalCard>;

/** "스타벅스는 식비로 분류해줘" */
export const AddCategoryRule: Story = {
  args: { changes: [{ kind: 'addCategoryRule', match: '스타벅스', category: '식비' }] },
};

export const RemoveCategoryRule: Story = {
  args: { changes: [{ kind: 'removeCategoryRule', match: '쿠팡', category: '소비' }] },
};

/** "엄마한테 보내는 건 송금으로 봐줘" */
export const AddTransferKeyword: Story = {
  args: { changes: [{ kind: 'addTransferKeyword', keyword: '엄마' }] },
};

/** "지출 분석을 간결하게 해줘" */
export const SetOption: Story = {
  args: {
    changes: [
      {
        kind: 'setOption',
        section: 'analyzeSpending',
        field: 'tone',
        before: 'friendly',
        after: 'concise',
      },
    ],
  },
};

/** 여러 설정을 한 번에 바꾸는 경우 */
export const ManyChanges: Story = {
  args: {
    changes: [
      { kind: 'addCategoryRule', match: '스타벅스', category: '식비' },
      { kind: 'addCategoryRule', match: '카카오T', category: '교통' },
      { kind: 'removeTransferKeyword', keyword: '토스' },
      { kind: 'excludeCategory', category: '여행' },
      {
        kind: 'setOption',
        section: 'cashflowPrediction',
        field: 'enabled',
        before: 'false',
        after: 'true',
      },
      {
        kind: 'setOption',
        section: 'cashflowPrediction',
        field: 'stance',
        before: 'standard',
        after: 'conservative',
      },
    ],
  },
};

export const Running: Story = {
  args: {
    status: 'running',
    changes: [{ kind: 'addCategoryRule', match: '스타벅스', category: '식비' }],
  },
};

export const Done: Story = {
  args: {
    status: 'done',
    changes: [{ kind: 'addCategoryRule', match: '스타벅스', category: '식비' }],
  },
};

export const Dismissed: Story = {
  args: {
    status: 'dismissed',
    changes: [{ kind: 'addCategoryRule', match: '스타벅스', category: '식비' }],
  },
};

export const Failed: Story = {
  args: {
    status: 'failed',
    changes: [{ kind: 'addCategoryRule', match: '스타벅스', category: '식비' }],
  },
};

export const LongKeyword: Story = {
  args: {
    changes: [
      {
        kind: 'addCategoryRule',
        match: '아주아주긴가맹점이름이들어간결제내역키워드입니다사십자까지',
        category: '아주 긴 이름을 가진 카테고리',
      },
    ],
  },
};
