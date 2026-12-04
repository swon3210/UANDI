import type { Meta, StoryObj } from '@storybook/react';
import { ChatMessage } from './ChatMessage';

const meta: Meta<typeof ChatMessage> = {
  title: 'Cashbook/Assistant/ChatMessage',
  component: ChatMessage,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof ChatMessage>;

export const User: Story = {
  args: { role: 'user', text: '점심 김치찌개 9000원' },
};

export const UserWithAttachments: Story = {
  args: {
    role: 'user',
    text: '이거 내역에 넣어줘',
    attachments: [
      { id: 'a1', kind: 'image', name: 'IMG_2031.png' },
      { id: 'a2', kind: 'pdf', name: '12월 카드 이용내역서.pdf', pageCount: 3 },
    ],
  },
};

/** 글 없이 첨부만 보낸 경우 */
export const UserAttachmentsOnly: Story = {
  args: {
    role: 'user',
    text: '',
    attachments: [{ id: 'a1', kind: 'image', name: 'receipt.jpg' }],
  },
};

export const Assistant: Story = {
  args: { role: 'assistant', text: '적어 뒀어요.', mood: 'ok' },
};

/** 답을 기다리는 중 — 아직 글자가 없다 */
export const AssistantThinking: Story = {
  args: { role: 'assistant', text: '', state: 'thinking' },
};

/** 사진을 막 보냈다 — 아직 한 장도 읽지 못했다 */
export const ReadingPhotosStarted: Story = {
  args: {
    role: 'assistant',
    text: '',
    state: 'thinking',
    progress: { done: 0, total: 4, unit: 'photo' },
  },
};

/** 사진 네 장 중 두 장을 읽었다 */
export const ReadingPhotosHalfway: Story = {
  args: {
    role: 'assistant',
    text: '',
    state: 'thinking',
    progress: { done: 2, total: 4, unit: 'photo' },
  },
};

/** 사진 한 장 — 장수를 세지 않는다 */
export const ReadingSinglePhoto: Story = {
  args: {
    role: 'assistant',
    text: '',
    state: 'thinking',
    progress: { done: 0, total: 1, unit: 'photo' },
  },
};

/** PDF가 섞여 있으면 쪽으로 센다 */
export const ReadingPdfPages: Story = {
  args: {
    role: 'assistant',
    text: '',
    state: 'thinking',
    progress: { done: 5, total: 12, unit: 'page' },
  },
};

/** 글자가 흘러나오는 중 */
export const AssistantStreaming: Story = {
  args: {
    role: 'assistant',
    text: '카드 내역으로 보여요. 모두 12건을 읽었고',
    mood: 'thinking',
    state: 'streaming',
  },
};

/** 악의적인 요청으로 판단해 처리하지 않았을 때 */
export const AssistantRefusal: Story = {
  args: {
    role: 'assistant',
    text: '그 요청은 도와드릴 수 없어요. 가계부에 적을 내역이나 보고 싶은 화면을 말해 주세요.',
    mood: 'sorry',
    tone: 'refusal',
  },
};

export const AssistantLongText: Story = {
  args: {
    role: 'assistant',
    mood: 'curious',
    text: '예산을 하나씩 정해 볼게요. 지출 카테고리는 모두 12개예요.\n먼저 식비부터 볼까요? 지난 석 달은 한 달에 평균 48만원을 쓰셨어요. 한 달에 얼마로 할까요?',
  },
};

/** 말풍선 아래에 카드가 붙는 자리 */
export const AssistantWithCardSlot: Story = {
  args: {
    role: 'assistant',
    text: '적어 뒀어요.',
    mood: 'ok',
    children: (
      <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
        카드 자리
      </div>
    ),
  },
};

export const LongWordsUser: Story = {
  args: {
    role: 'user',
    text: 'https://example.com/a-very-long-url-without-any-breaks-that-should-wrap-inside-the-bubble?query=1234567890',
  },
};
