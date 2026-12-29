import type { Meta, StoryObj } from '@storybook/react';
import { CategoryProposalCard } from './CategoryProposalCard';

const meta: Meta<typeof CategoryProposalCard> = {
  title: 'Cashbook/Assistant/CategoryProposalCard',
  component: CategoryProposalCard,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    mode: 'add',
    name: '반려동물',
    icon: 'paw_print',
    color: '#F2A65A',
    group: 'expense',
    subGroup: 'variable_common',
    status: 'pending',
    onConfirm: () => console.log('confirm'),
    onCancel: () => console.log('cancel'),
  },
};
export default meta;

type Story = StoryObj<typeof CategoryProposalCard>;

/** "반려동물 카테고리 만들어줘" */
export const Add: Story = {};

/** 하위 카테고리로 추가 */
export const AddChild: Story = {
  args: { name: '외식', icon: 'bowl_food', color: '#E8837A', parentName: '식비' },
};

/** "교통 카테고리 이름을 대중교통으로 바꿔줘" */
export const UpdateName: Story = {
  args: {
    mode: 'update',
    name: '교통',
    icon: 'bus',
    color: '#5C9CE6',
    subGroup: 'variable_personal',
    changes: [{ field: 'name', before: '교통', after: '대중교통' }],
  },
};

/** 여러 항목을 한 번에 수정 */
export const UpdateManyFields: Story = {
  args: {
    mode: 'update',
    name: '식비',
    icon: 'bowl_food',
    color: '#E8837A',
    changes: [
      { field: 'description', before: '', after: '장보기와 외식을 모두 포함해요' },
      { field: 'examples', before: '마트', after: '마트, 배달, 외식' },
      { field: 'icon', before: 'bowl_food', after: 'shopping_bag' },
      { field: 'color', before: '#E8837A', after: '#4CAF86' },
    ],
  },
};

/** "적금을 저축으로 바꿔줘" */
export const MoveToSaving: Story = {
  args: {
    mode: 'update',
    name: '적금',
    icon: 'piggy_bank',
    color: '#5C9CE6',
    subGroup: 'fixed_expense',
    changes: [{ field: 'subGroup', before: 'fixed_expense', after: 'saving' }],
  },
};

/** 하위 카테고리가 따라 옮겨지고, 정해 둔 정기 발생이 꺼지는 구분으로 갈 때 */
export const MoveWithNotes: Story = {
  args: {
    ...MoveToSaving.args,
    subGroup: 'saving',
    changes: [{ field: 'subGroup', before: 'saving', after: 'variable_common' }],
    childNames: ['주택청약', '정기적금'],
    clearsRecurrence: true,
  },
};

export const Running: Story = { args: { status: 'running' } };

export const AddDone: Story = { args: { status: 'done' } };

export const UpdateDone: Story = {
  args: {
    mode: 'update',
    name: '교통',
    icon: 'bus',
    color: '#5C9CE6',
    subGroup: 'variable_personal',
    changes: [{ field: 'name', before: '교통', after: '대중교통' }],
    status: 'done',
  },
};

export const Dismissed: Story = { args: { status: 'dismissed' } };

/** 이미 있는 이름 — 사유를 문장으로 보여 준다 */
export const FailedDuplicateName: Story = {
  args: { name: '식비', icon: 'bowl_food', status: 'failed', errorCode: 'DUPLICATE_NAME' },
};

/** 규칙 위반이 아닌 실패(네트워크 등) */
export const FailedGeneric: Story = { args: { status: 'failed' } };

export const IncomeCategory: Story = {
  args: {
    name: '부업',
    icon: 'briefcase',
    color: '#4CAF86',
    group: 'income',
    subGroup: 'irregular_income',
  },
};

export const LongName: Story = {
  args: { name: '아주 긴 이름을 가진 카테고리 이름입니다 정말로 길어서 잘려야 해요' },
};

/** "반려동물 카테고리 지워줘" — 하위 카테고리도, 적힌 내역도 없다 */
export const Delete: Story = { args: { mode: 'delete' } };

/** 하위 카테고리와 적힌 내역이 있는 카테고리를 지울 때 */
export const DeleteWithChildrenAndEntries: Story = {
  args: {
    mode: 'delete',
    name: '식비',
    icon: 'bowl_food',
    color: '#E8837A',
    childNames: ['외식', '배달', '장보기'],
    usedCount: 42,
  },
};

export const DeleteDone: Story = { args: { mode: 'delete', status: 'done', usedCount: 3 } };

export const DeleteDismissed: Story = { args: { mode: 'delete', status: 'dismissed' } };
