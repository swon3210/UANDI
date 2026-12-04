import type { Meta, StoryObj } from '@storybook/react';
import { DetailsLink } from './DetailsLink';

const meta: Meta<typeof DetailsLink> = {
  title: 'Cashbook/Assistant/DetailsLink',
  component: DetailsLink,
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
  args: { onOpen: () => console.log('open') },
};
export default meta;

type Story = StoryObj<typeof DetailsLink>;

/** "이번 달 식비 얼마 썼어?" → 같은 조건의 내역 */
export const History: Story = {
  args: { page: 'history', pageLabel: '내역', details: ['2026년 12월', '지출', '식비'] },
};

/** "식비 예산 얼마야?" → 예산 항목 */
export const Budget: Story = {
  args: { page: 'planItems', pageLabel: '예산 항목', details: ['지출'] },
};

/** "고정 지출 뭐 있어?" → 현금흐름(조건 없음) */
export const Cashflow: Story = {
  args: { page: 'cashflow', pageLabel: '현금흐름' },
};

/** "최근 상대방 내역 알려줘" → 작성자 조건이 붙는다 */
export const Partner: Story = {
  args: { page: 'history', pageLabel: '내역', details: ['2026. 9. 6. ~ 2026. 12. 4.', '현우'] },
};

/** "택시 들어간 내역 알려줘" → 글자 조건이 붙는다 */
export const Keyword: Story = {
  args: { page: 'history', pageLabel: '내역', details: ['2026. 9. 6. ~ 2026. 12. 4.', '‘택시’'] },
};

/** "최근에 얼마 기록됐지?" → 최근 90일 범위 + 긴 카테고리 이름(두 줄에서 자른다) */
export const LongConditions: Story = {
  args: {
    page: 'history',
    pageLabel: '내역',
    details: [
      '2026. 9. 6. ~ 2026. 12. 4.',
      '지출',
      '주택담보대출 이자(국민은행 고정금리 30년 상환)',
    ],
  },
};
