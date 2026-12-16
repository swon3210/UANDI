import type { Meta, StoryObj } from '@storybook/react';
import { Sheet } from '@uandi/ui';
import { draftFromReceiptItems } from '@/utils/split-entry';
import type { SplitReceipt } from '@/utils/split-entry';
import { SplitEntrySheet } from './SplitEntrySheet';

const EXPENSE_CATEGORIES = ['식비', '소모품', '데이트', '여행', '여가', '개인 식비', '교통'];

const meta: Meta<typeof SplitEntrySheet> = {
  title: 'Cashbook/SplitEntrySheet',
  component: SplitEntrySheet,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <Sheet open>
        <Story />
      </Sheet>
    ),
  ],
  args: {
    entry: {
      type: 'expense',
      amount: 140000,
      category: '식비',
      description: '코스트코',
      date: new Date('2026-12-14T12:00:00'),
    },
    categoryNames: EXPENSE_CATEGORIES,
    currency: 'KRW',
    onSubmit: (parts) => console.log('split', parts),
    onClose: () => {},
  },
};

export default meta;
type Story = StoryObj<typeof SplitEntrySheet>;

/** 막 열었을 때 — 전액이 원래 카테고리에 남아 있고 빈 줄 하나. 나누기 버튼은 꺼져 있다 */
export const Default: Story = {};

/** 소모품 48,000원을 떼어 낸 상태 — 남는 금액 92,000원, "2건으로 나누기" 활성 */
export const TwoWay: Story = {
  args: { initialRows: [{ category: '소모품', amount: 48000 }] },
};

/** 세 카테고리로 나누기 */
export const ThreeWay: Story = {
  args: {
    initialRows: [
      { category: '소모품', amount: 48000 },
      { category: '여행', amount: 20000 },
    ],
  },
};

/** 떼어 낸 금액이 원래 금액을 넘음 — 남는 금액이 경고색, 안내 문구, 버튼 비활성 */
export const OverAmount: Story = {
  args: {
    initialRows: [
      { category: '소모품', amount: 90000 },
      { category: '여행', amount: 60000 },
    ],
  },
};

/** 금액은 적었지만 카테고리를 고르지 않음 — 버튼 비활성 */
export const MissingCategory: Story = {
  args: { initialRows: [{ category: '', amount: 48000 }] },
};

/** 긴 메모와 긴 카테고리 이름 — 한 줄에서 말줄임 */
export const LongText: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 1234500,
      category: '부모님 생신·명절 선물과 용돈',
      description: '코스트코 양재점 연말 장보기(부모님 선물 세트 + 생필품 + 크리스마스 파티 음식)',
      date: new Date('2026-12-24T12:00:00'),
    },
    categoryNames: [
      ...EXPENSE_CATEGORIES,
      '부모님 생신·명절 선물과 용돈',
      '반려동물 병원·사료·용품',
    ],
    initialRows: [{ category: '반려동물 병원·사료·용품', amount: 234500 }],
  },
};

/** 메모가 없는 내역 — 날짜만 보인다 */
export const NoMemo: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 56000,
      category: '식비',
      description: '',
      date: new Date('2026-12-02T12:00:00'),
    },
  },
};

/** 수입 내역 — 금액이 수입색 */
export const Income: Story = {
  args: {
    entry: {
      type: 'income',
      amount: 500000,
      category: '부업',
      description: '외주 + 중고 판매',
      date: new Date('2026-12-10T12:00:00'),
    },
    categoryNames: ['정기급여', '상여', '인센티브', '부업'],
    initialRows: [{ category: '인센티브', amount: 120000 }],
  },
};

/** 달러 가계부 — 금액 입력에 통화 기호와 소수 */
export const UsdCurrency: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 18450,
      category: '식비',
      description: 'Costco',
      date: new Date('2026-12-14T12:00:00'),
    },
    currency: 'USD',
    initialRows: [{ category: '소모품', amount: 6250 }],
  },
};

/** 지워진 카테고리를 쓰던 내역 — 원래 카테고리를 선택지 맨 앞에 넣는다 */
export const OrphanCategory: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 80000,
      category: '옛 카테고리',
      description: '이마트',
      date: new Date('2026-12-05T12:00:00'),
    },
  },
};

/** 저장 중 — 버튼 비활성 */
export const Submitting: Story = {
  args: { initialRows: [{ category: '소모품', amount: 48000 }], isSubmitting: true },
};

// ── 영수증으로 채우기 (2단계) ──

/** 영수증을 시트의 처음 값(줄·품목·합계)으로 바꾼다 — 남는 금액 줄은 식비 */
function filledWith(receipt: SplitReceipt) {
  const draft = draftFromReceiptItems(receipt.items, '식비');
  return {
    initialRows: draft.rows,
    initialItems: draft.items,
    initialReceiptTotal: receipt.receiptTotal,
  };
}

const COSTCO_RECEIPT: SplitReceipt = {
  items: [
    { name: '불고기', amount: 38000, category: '식비' },
    { name: '연어', amount: 34000, category: '식비' },
    { name: '우유', amount: 20000, category: '식비' },
    { name: '키친타월', amount: 26000, category: '소모품' },
    { name: '세제', amount: 22000, category: '소모품' },
  ],
  receiptTotal: 140000,
};

/** 영수증 버튼이 있는 처음 상태 — 누르면 1초 뒤 코스트코 영수증으로 채워진다 */
export const WithReceiptButton: Story = {
  args: {
    onReadReceipt: () => new Promise((resolve) => setTimeout(() => resolve(COSTCO_RECEIPT), 1000)),
  },
};

/** 영수증으로 채운 상태 — 소모품 줄 48,000원, 품목은 자기 카테고리 줄 아래. 품목의 카테고리를 바꾸면 옮겨진다 */
export const ReceiptFilled: Story = {
  args: { onReadReceipt: async () => COSTCO_RECEIPT, ...filledWith(COSTCO_RECEIPT) },
};

/** 영수증을 읽는 중 — 버튼이 비활성으로 바뀌고 입력해 둔 줄은 그대로 보인다 */
export const ReceiptReading: Story = {
  args: {
    initialRows: [{ category: '소모품', amount: 48000 }],
    onReadReceipt: () => new Promise(() => {}),
  },
  // 숨겨 둔 파일 입력에 사진을 넣어 "읽는 중" 상태로 만든다
  play: async ({ canvasElement }) => {
    const input = canvasElement.ownerDocument.querySelector<HTMLInputElement>(
      '[data-testid="split-receipt-file-input"]'
    );
    if (!input) return;
    const transfer = new DataTransfer();
    transfer.items.add(new File(['x'], 'receipt.png', { type: 'image/png' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  },
};

/** 영수증 합계(138,000)가 내역 금액(140,000)과 다름 — 안내가 뜨고 차액은 남는 금액에 남는다 */
export const ReceiptMismatch: Story = {
  args: {
    onReadReceipt: async () => COSTCO_RECEIPT,
    ...filledWith({
      items: [
        ...COSTCO_RECEIPT.items.slice(0, 2),
        { name: '우유', amount: 18000, category: '식비' },
      ].concat(COSTCO_RECEIPT.items.slice(3)),
      receiptTotal: 138000,
    }),
  },
};

/** 외화(USD) 영수증 — 품목 금액을 내역 금액에 비례해 환산했다는 안내가 뜬다 */
export const ReceiptConverted: Story = {
  args: {
    ...filledWith({
      items: [
        { name: 'Vitamin D3 & K2', amount: 56000, category: '식비' },
        { name: 'CoQ10', amount: 36000, category: '식비' },
        { name: 'Lip Medex', amount: 21000, category: '소모품' },
        { name: 'Whitestrips', amount: 27000, category: '소모품' },
      ],
      receiptTotal: 140000,
    }),
    initialConvertedFrom: 'USD',
  },
};

/** 분류하지 못한 품목(카테고리 빈 문자열)은 남는 금액 줄에 놓인다 */
export const ReceiptUnclassified: Story = {
  args: {
    onReadReceipt: async () => COSTCO_RECEIPT,
    ...filledWith({
      items: [
        { name: '불고기', amount: 38000, category: '식비' },
        { name: 'KS 멀티팩 A-12', amount: 54000, category: '' },
        { name: '키친타월', amount: 26000, category: '소모품' },
        { name: '세제', amount: 22000, category: '소모품' },
      ],
      receiptTotal: 140000,
    }),
  },
};

/** 품목이 많고 이름이 긴 영수증 — 세 카테고리, 시트 안에서 스크롤 */
export const ReceiptManyItems: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 312400,
      category: '식비',
      description: '코스트코 양재점',
      date: new Date('2026-12-14T12:00:00'),
    },
    onReadReceipt: async () => COSTCO_RECEIPT,
    ...filledWith({
      items: [
        { name: '커클랜드 시그니처 유기농 냉동 블루베리 1.36kg', amount: 15990, category: '식비' },
        { name: '호주산 와규 불고기', amount: 42900, category: '식비' },
        { name: '노르웨이 생연어 필렛', amount: 38500, category: '식비' },
        { name: '서울우유 2.3L x 2', amount: 9980, category: '식비' },
        { name: '로티세리 치킨', amount: 7990, category: '식비' },
        { name: '베이글 6입 x 2', amount: 8990, category: '식비' },
        { name: '커클랜드 키친타월 12롤', amount: 26990, category: '소모품' },
        { name: '다우니 세탁세제 5.03L', amount: 22490, category: '소모품' },
        { name: '크리넥스 화장지 30롤', amount: 24990, category: '소모품' },
        { name: '지퍼백 대용량', amount: 13990, category: '소모품' },
        { name: '캠핑 의자', amount: 49900, category: '여행' },
        { name: '보냉백', amount: 19900, category: '여행' },
        { name: '타이어 공기압 게이지', amount: 29800, category: '' },
      ],
      receiptTotal: 312400,
    }),
  },
};

/** 영수증 금액이 내역보다 큼(다른 영수증) — 남는 금액이 0 이하라 나눌 수 없다 */
export const ReceiptOverAmount: Story = {
  args: {
    entry: {
      type: 'expense',
      amount: 40000,
      category: '식비',
      description: '코스트코',
      date: new Date('2026-12-14T12:00:00'),
    },
    onReadReceipt: async () => COSTCO_RECEIPT,
    ...filledWith(COSTCO_RECEIPT),
  },
};

/** 미리보기(카드 내역 + 영수증)에서 연 상태 — 영수증 버튼이 없고, [적용]과 [나누지 않기]가 있다 */
export const AdjustFromPreview: Story = {
  args: {
    ...filledWith(COSTCO_RECEIPT),
    submitLabel: '적용',
    onUnsplit: () => console.log('unsplit'),
  },
};
