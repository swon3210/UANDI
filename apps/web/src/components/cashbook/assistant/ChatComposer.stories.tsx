import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { ChatComposer, type ComposerAttachment } from './ChatComposer';

const TINY_IMAGE =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="%23E8837A"/></svg>';

const ATTACHMENTS: ComposerAttachment[] = [
  { id: 'a1', kind: 'image', name: 'IMG_2031.png', dataUrl: TINY_IMAGE },
  { id: 'a2', kind: 'pdf', name: '12월 카드 이용내역서.pdf', pageCount: 3 },
];

const meta: Meta<typeof ChatComposer> = {
  title: 'Cashbook/Assistant/ChatComposer',
  component: ChatComposer,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    value: '',
    attachments: [],
    onChange: () => {},
    onSubmit: () => console.log('submit'),
    onAttachFiles: (files) => console.log('attach', files),
    onRemoveAttachment: (id) => console.log('remove', id),
  },
};
export default meta;

type Story = StoryObj<typeof ChatComposer>;

/** 입력이 없으면 전송 버튼이 꺼져 있다 */
export const Empty: Story = {};

export const WithText: Story = { args: { value: '점심 김치찌개 9000원' } };

export const WithAttachments: Story = {
  args: { value: '이거 내역에 넣어줘', attachments: ATTACHMENTS },
};

const PHOTOS: ComposerAttachment[] = [
  { id: 'p1', kind: 'image', name: 'statement.png', dataUrl: TINY_IMAGE },
  { id: 'p2', kind: 'image', name: 'receipt-1.png', dataUrl: TINY_IMAGE },
  { id: 'p3', kind: 'image', name: 'receipt-2.png', dataUrl: TINY_IMAGE },
];

/** 첨부를 올리면 썸네일 아래 버튼으로 종류(결제 내역 / 영수증)를 바꿀 수 있다 */
export const PurposeToggle: Story = {
  args: { attachments: PHOTOS, receiptMarks: { ids: [], onChange: () => {} } },
};

/** 내역 사진 1장 + 나눌 영수증으로 표시한 2장 */
export const WithReceipts: Story = {
  args: {
    value: '코스트코 다녀왔어',
    attachments: PHOTOS,
    receiptMarks: { ids: ['p2', 'p3'], onChange: () => {} },
  },
};

/** 나눌 영수증만 있는 상태 — 나눌 내역이 필요하다고 알린다 */
export const ReceiptOnly: Story = {
  args: {
    attachments: PHOTOS.slice(1, 2),
    receiptMarks: { ids: ['p2'], onChange: () => {} },
  },
};

/** 첨부를 압축·렌더링하는 중 */
export const ProcessingFiles: Story = { args: { processingFiles: true } };

export const MultilineText: Story = {
  args: {
    value:
      '어제 택시 15000원\n오늘 점심 김밥 5천원\n커피 4500원\n저녁 장보기 32,400원\n월급 350만원 들어옴\n관리비 18만원',
  },
};

function InteractiveComposer(args: ComponentProps<typeof ChatComposer>) {
  const [value, setValue] = useState('');
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  return (
    <ChatComposer
      {...args}
      value={value}
      onChange={setValue}
      attachments={attachments}
      onAttachFiles={(files) =>
        setAttachments((prev) => [
          ...prev,
          ...files.map((file, i) => ({
            id: `${Date.now()}-${i}`,
            kind: file.type === 'application/pdf' ? ('pdf' as const) : ('image' as const),
            name: file.name,
            dataUrl: file.type === 'application/pdf' ? undefined : URL.createObjectURL(file),
          })),
        ])
      }
      onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
      onSubmit={() => {
        setValue('');
        setAttachments([]);
      }}
    />
  );
}

/** 직접 써 볼 수 있는 상태 */
export const Interactive: Story = {
  render: (args) => <InteractiveComposer {...args} />,
};
