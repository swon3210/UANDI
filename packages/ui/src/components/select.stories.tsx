import type { Meta, StoryObj } from '@storybook/react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from './select';

const meta: Meta<typeof Select> = {
  title: 'Components/Select',
  component: Select,
  decorators: [
    (Story) => (
      <div className="w-64 p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof Select>;

const CATEGORIES = ['식비', '소모품', '데이트', '여행', '여가', '개인 식비', '교통'];

/** 값이 없을 때 — 자리 표시 문구 */
export const Placeholder: Story = {
  render: () => (
    <Select>
      <SelectTrigger aria-label="카테고리">
        <SelectValue placeholder="카테고리 선택" />
      </SelectTrigger>
      <SelectContent>
        {CATEGORIES.map((name) => (
          <SelectItem key={name} value={name}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
};

/** 열린 상태 — 선택된 항목은 오른쪽 체크, 고를 수 없는 항목은 흐리게 */
export const Open: Story = {
  render: () => (
    <Select defaultValue="소모품" defaultOpen>
      <SelectTrigger aria-label="카테고리">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {CATEGORIES.map((name) => (
          <SelectItem key={name} value={name} disabled={name === '식비'}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
};

/** 묶음 제목과 구분선 */
export const Grouped: Story = {
  render: () => (
    <Select defaultValue="식비" defaultOpen>
      <SelectTrigger aria-label="카테고리">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>변동 지출 (공통)</SelectLabel>
          <SelectItem value="식비">식비</SelectItem>
          <SelectItem value="소모품">소모품</SelectItem>
        </SelectGroup>
        <SelectSeparator />
        <SelectGroup>
          <SelectLabel>변동 지출 (개인)</SelectLabel>
          <SelectItem value="개인 식비">개인 식비</SelectItem>
          <SelectItem value="교통">교통</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  ),
};

/** 항목이 많을 때 — 목록 높이를 묶고 안에서 스크롤 */
export const ManyItems: Story = {
  render: () => (
    <Select defaultValue="카테고리 12" defaultOpen>
      <SelectTrigger aria-label="카테고리">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Array.from({ length: 30 }, (_, i) => `카테고리 ${i + 1}`).map((name) => (
          <SelectItem key={name} value={name}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
};

/** 긴 이름 — 버튼에서는 한 줄 말줄임, 목록에서는 줄바꿈 */
export const LongLabel: Story = {
  render: () => (
    <Select defaultValue="long" defaultOpen>
      <SelectTrigger aria-label="카테고리">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="long">부모님 생신·명절 선물과 용돈, 그리고 경조사비</SelectItem>
        <SelectItem value="short">식비</SelectItem>
      </SelectContent>
    </Select>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Select defaultValue="식비" disabled>
      <SelectTrigger aria-label="카테고리">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="식비">식비</SelectItem>
      </SelectContent>
    </Select>
  ),
};
