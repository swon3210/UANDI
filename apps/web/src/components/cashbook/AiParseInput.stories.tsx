import type { Meta, StoryObj } from '@storybook/react';
import type { ParsedEntry, ParseCategoryInput } from '@/services/ai';
import { AiParseInput, type AiParseOutcome } from './AiParseInput';

const mockCategories = ['식비', '교통', '쇼핑', '의료', '문화/여가', '주거/관리비'];

const today = new Date().toISOString().split('T')[0];

const mockParseFnSingle = async (
  text: string,
  _categories: ParseCategoryInput[],
  images?: string[],
  pdfs?: { name: string; pages: string[] }[]
): Promise<AiParseOutcome> => {
  await new Promise((r) => setTimeout(r, 800));
  // 이미지 1장 = 1건, PDF는 페이지당 1건으로 흉내 낸다
  const imagesCount =
    (images?.length ?? 0) + (pdfs ?? []).reduce((sum, p) => sum + p.pages.length, 0);
  const base: ParsedEntry[] = [
    {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: text.replace(/\d+.*$/, '').trim() || '김치찌개',
      date: today,
      confidence: 0.95,
    },
  ];
  const fromImages = Array.from(
    { length: imagesCount },
    (_, i): ParsedEntry => ({
      type: 'expense',
      amount: 12000 + i * 1000,
      category: '식비',
      description: `영수증 ${i + 1}`,
      date: today,
      confidence: 0.82,
    })
  );
  return { entries: [...base.slice(0, text.trim() ? 1 : 0), ...fromImages].slice(0, 100) };
};

const mockParseFnMulti = async (text: string): Promise<AiParseOutcome> => {
  await new Promise((r) => setTimeout(r, 800));
  const lines = text
    .split(/\n|,/)
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    entries: lines.map(
      (line, i): ParsedEntry => ({
        type: i === lines.length - 1 ? 'income' : 'expense',
        amount: (i + 1) * 5000,
        category: i === lines.length - 1 ? '정기급여' : '식비',
        description: line,
        date: today,
        confidence: 0.9,
      })
    ),
  };
};

const mockParseFnError = async (): Promise<AiParseOutcome> => {
  await new Promise((r) => setTimeout(r, 300));
  throw new Error('일일 사용 한도를 초과했습니다');
};

const mockParseFnSlow = async (): Promise<AiParseOutcome> => {
  await new Promise((r) => setTimeout(r, 60_000));
  return { entries: [] };
};

/** 거래를 하나도 찾지 못한 경우 — 입력을 남긴 채 안내 문구만 보여 준다 */
const mockParseFnEmpty = async (): Promise<AiParseOutcome> => {
  await new Promise((r) => setTimeout(r, 300));
  return { entries: [] };
};

/** 첨부 일부만 읽은 경우 — 읽은 내역으로 진행하고 토스트로 알린다 */
const mockParseFnPartial = async (text: string): Promise<AiParseOutcome> => {
  await new Promise((r) => setTimeout(r, 300));
  return {
    entries: [
      {
        type: 'expense',
        amount: 9000,
        category: '식비',
        description: text.trim() || '김치찌개',
        date: today,
        confidence: 0.95,
      },
    ],
    failedCount: 1,
    totalCount: 3,
  };
};

const meta: Meta<typeof AiParseInput> = {
  title: 'Cashbook/AiParseInput',
  component: AiParseInput,
  decorators: [
    (Story) => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AiParseInput>;

export const Default: Story = {
  args: {
    categories: mockCategories,
    parseFn: mockParseFnSingle,
    onParsed: (results) => console.log('Parsed:', results),
  },
};

export const Multi: Story = {
  args: {
    categories: mockCategories,
    parseFn: mockParseFnMulti,
    onParsed: (results) => console.log('Parsed multi:', results),
  },
};

export const Error: Story = {
  args: {
    categories: mockCategories,
    parseFn: mockParseFnError,
    onParsed: (results) => console.log('Parsed:', results),
  },
};

export const WithImageAttach: Story = {
  name: 'With Image Attach (영수증 첨부 가능)',
  args: {
    categories: mockCategories,
    parseFn: mockParseFnSingle,
    onParsed: (results) => console.log('Parsed:', results),
  },
  parameters: {
    docs: {
      description: {
        story:
          '클립 버튼을 눌러 영수증 이미지를 최대 10장까지 첨부할 수 있다. 텍스트 없이 이미지만으로도 제출 가능.',
      },
    },
  },
};

/** 첨부(사진·PDF)를 올리면 썸네일 아래 버튼으로 종류를 '영수증'(합쳐서 10장까지)으로 바꿀 수 있다 */
export const WithReceiptMarks: Story = {
  name: 'With Receipt Marks (첨부 종류 고르기)',
  args: {
    categories: mockCategories,
    parseFn: mockParseFnSingle,
    allowReceiptMarks: true,
    onParsed: (results, _text, _hasAttachments, receipt) =>
      console.log('Parsed:', results, 'receipt:', receipt),
  },
};

export const SubmittingLoading: Story = {
  name: 'Submitting (Loading)',
  args: {
    categories: mockCategories,
    parseFn: mockParseFnSlow,
    onParsed: (results) => console.log('Parsed:', results),
  },
  parameters: {
    docs: {
      description: {
        story: '제출 중 상태. Submit 버튼에 스피너가 뜨고 textarea는 비활성화된다.',
      },
    },
  },
};

export const NoEntriesFound: Story = {
  name: 'No Entries Found (내역을 찾지 못함)',
  args: {
    categories: mockCategories,
    parseFn: mockParseFnEmpty,
    onParsed: (results) => console.log('Parsed:', results),
  },
};

export const PartialFailure: Story = {
  name: 'Partial Failure (첨부 일부 실패 토스트)',
  args: {
    categories: mockCategories,
    parseFn: mockParseFnPartial,
    onParsed: (results) => console.log('Parsed:', results),
  },
};
