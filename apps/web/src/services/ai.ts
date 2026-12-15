import dayjs from 'dayjs';
import { getAuth } from '@/lib/firebase/config';
import type { CashbookEntryType, EntryCategorySource } from '@/types';
import type { CategoryHint } from '@/utils/category-hints';
import type { SuggestedCategory } from '@/lib/ai/parse-entries-core';
import type { LlmPrediction } from '@/utils/cashflow';

export async function getAuthHeaders(): Promise<HeadersInit> {
  const auth = getAuth();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) throw new Error('NOT_AUTHENTICATED');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

// ── 자연어 가계부 다건 파싱 ──

/**
 * AI API 오류 코드. 서버가 보낸 문구(한국어)는 화면에 쓰지 않고, 화면은 코드를 보고 표시 언어 문구를 고른다
 * (`useAiErrorMessage`, docs/10-i18n.md 「서버 오류」).
 */
export const AI_RATE_LIMITED = 'AI_RATE_LIMITED';
export const AI_REQUEST_FAILED = 'AI_REQUEST_FAILED';

function aiRequestError(res: Response): Error {
  return new Error(res.status === 429 ? AI_RATE_LIMITED : AI_REQUEST_FAILED);
}

/** AI가 거래를 하나도 찾지 못했을 때의 오류 코드(화면이 안내 문구로 바꾼다). */
export const AI_NO_ENTRIES = 'AI_NO_ENTRIES';

export type ParsedEntry = {
  type: CashbookEntryType;
  amount: number;
  category: string;
  description: string;
  date: string;
  confidence: number;
  /** 계좌 내역 중 단순 송금으로 판단된 항목(미리보기에서 확인 대상으로 표시). */
  isTransfer?: boolean;
  /** 계좌 내역의 카드대금 일괄출금(미리보기에서 표시하고 기본으로 추가에서 뺀다). */
  isCardPayment?: boolean;
  /** 이 내역이 나온 첨부의 순번(0부터). 텍스트에서 나온 내역은 없다. */
  sourceIndex?: number;
  /** 카테고리 출처. 그대로 추가하면 내역에 함께 저장되어 힌트 생성에서 구분된다. */
  categorySource?: EntryCategorySource;
};

/** 파싱에 넘기는 카테고리. 이름만 줄 수도 있고, 구분·설명·예시를 함께 줄 수도 있다. */
export type ParseCategoryInput =
  | string
  | {
      name: string;
      group?: CashbookEntryType;
      description?: string;
      examples?: string[];
    };

/**
 * 카테고리 목록을 파싱 요청용으로 바꾼다. 모델이 수입/지출 구분과 설명·예시를 보고 고르게 한다.
 * 커플 카테고리(CashbookCategory)와 기본 카테고리(DefaultCategory) 모두 받을 수 있다.
 */
export function toParseCategories(
  categories: {
    name: string;
    group: CashbookEntryType;
    description?: string;
    examples?: string[];
  }[]
): ParseCategoryInput[] {
  return categories.map((c) => ({
    name: c.name,
    group: c.group,
    ...(c.description ? { description: c.description } : {}),
    ...(c.examples && c.examples.length > 0 ? { examples: c.examples } : {}),
  }));
}

export type ParseEntriesOptions = {
  /**
   * 첨부 이미지 분류. 'account'면 카드대금 일괄출금 제외, 'card'면 카드 내역 검증.
   * 주지 않으면 모델이 통장 내역인지 스스로 판단해 같은 규칙을 적용한다(빠른 추가).
   */
  imageKind?: 'account' | 'card';
  /** 과거 내역 기반 "설명 → 카테고리" 힌트(useCategoryHints). 비슷한 설명의 새 내역 분류에 쓰인다. */
  categoryHints?: CategoryHint[];
  /** 이용내역서 PDF. 클라이언트가 페이지별로 렌더링한 이미지 data URL 묶음. */
  pdfs?: ParsedPdfAttachment[];
  /** true면 목록에 맞는 게 없을 때 새 카테고리를 제안받는다(지난 내역 가져오기). */
  allowNewCategories?: boolean;
  /**
   * 나눌 영수증·주문 내역 사진(data URL, 한 결제의 1~5장). 내역으로 읽지 않고 품목만 읽어
   * `receipt`로 돌려준다 — docs/pages/inner/cashbook-split.md 「3단계」.
   */
  receiptImages?: string[];
};

export type { SuggestedCategory };

export type ParseEntriesResult = {
  /** 거래를 찾지 못했으면 빈 배열 */
  entries: ParsedEntry[];
  /** allowNewCategories일 때만. 서버가 정리한(중복·기존 이름 제거) 제안 목록 */
  suggestedCategories: SuggestedCategory[];
  /** 읽지 못한 첨부(이미지·PDF 페이지) 수. 일부만 실패하면 entries에는 읽은 것만 들어 있다. */
  failedCount: number;
  /** 첨부 전체 수(이미지·PDF 페이지). 텍스트만 보냈으면 0. */
  totalCount: number;
  /** imageKind를 줬는데 첨부 이미지가 그 종류가 아니라고 판단됐는지 */
  imageKindMismatch: boolean;
  /** 나눌 영수증에서 읽은 품목(1개 이상 읽었을 때만) */
  receipt?: ParseReceiptResult;
  /** receiptImages를 보냈을 때만: 품목을 읽었는지, 없었는지, 호출이 실패했는지 */
  receiptStatus?: 'read' | 'empty' | 'failed';
};

export type ParsedPdfAttachment = {
  name: string;
  /** 페이지별 렌더링 이미지(data URL) */
  pages: string[];
};

/** 파싱 요청 1회. entries와 함께 새 카테고리 제안·부분 실패·이미지 종류 불일치 여부를 돌려준다. */
export async function parseEntriesWithSuggestions(
  text: string,
  categories: ParseCategoryInput[],
  images?: string[],
  options?: ParseEntriesOptions
): Promise<ParseEntriesResult> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/parse-entries', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      text,
      categories,
      images,
      imageKind: options?.imageKind,
      categoryHints: options?.categoryHints,
      pdfs: options?.pdfs,
      allowNewCategories: options?.allowNewCategories,
      receiptImages: options?.receiptImages,
      // 기기 로컬 날짜. 서버(UTC)의 오늘은 한국 시간 0~9시에 하루 늦다
      today: dayjs().format('YYYY-MM-DD'),
    }),
  });

  if (!res.ok) throw aiRequestError(res);

  const data = (await res.json()) as {
    entries: ParsedEntry[];
    imageKindMismatch?: boolean;
    suggestedCategories?: SuggestedCategory[];
    failedCount?: number;
    totalCount?: number;
    receipt?: ParseReceiptResult;
    receiptStatus?: 'read' | 'empty' | 'failed';
  };
  return {
    entries: data.entries,
    suggestedCategories: data.suggestedCategories ?? [],
    failedCount: data.failedCount ?? 0,
    totalCount: data.totalCount ?? 0,
    imageKindMismatch: data.imageKindMismatch ?? false,
    ...(data.receipt ? { receipt: data.receipt } : {}),
    ...(data.receiptStatus ? { receiptStatus: data.receiptStatus } : {}),
  };
}

// ── 지출 분석 (스트리밍) ──

export type AnalyzeSpendingParams = {
  entries: {
    type: CashbookEntryType;
    amount: number;
    category: string;
    date: string;
    description: string;
  }[];
  year: number;
  month: number;
  budget?: {
    categoryId: string;
    budgetAmount: number;
    category: string;
  }[];
};

// ── 현금흐름 LLM 예측 ──

export type PredictCashflowParams = {
  entries: {
    type: CashbookEntryType;
    amount: number;
    category: string;
    date: string;
    description: string;
  }[];
  horizonStart: string;
  horizonEnd: string;
  declaredCategories: string[];
  categories: string[];
};

/** 과거 패턴 기반 예상 지출/수입을 LLM으로 추정한다(표시 전용, 잔액 미반영). */
export async function predictCashflow(params: PredictCashflowParams): Promise<LlmPrediction[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/predict-cashflow', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  if (!res.ok) throw aiRequestError(res);

  const { predictions } = (await res.json()) as { predictions: LlmPrediction[] };
  return predictions;
}

/** `data: {"text"}` SSE 응답을 텍스트 청크로 풀어낸다. `[DONE]`에서 끝난다. */
async function* readSseText(res: Response): AsyncGenerator<string> {
  const reader = res.body?.getReader();
  if (!reader) throw new Error(AI_REQUEST_FAILED);

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6);
      if (data === '[DONE]') return;
      try {
        const parsed = JSON.parse(data);
        if (parsed.text) yield parsed.text as string;
      } catch {
        // JSON 파싱 실패 시 무시
      }
    }
  }
}

export async function analyzeSpending(
  params: AnalyzeSpendingParams,
  onChunk: (text: string) => void
): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/analyze-spending', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  if (!res.ok) throw aiRequestError(res);

  for await (const text of readSseText(res)) onChunk(text);
}

// ── 카테고리 AI 종합 분석 (대시보드 기간 비교의 "AI 분석" 드릴다운) ──

export type CategoryAnalysisParams = {
  group: 'expense' | 'income';
  /** 분석 범위 이름 (예: 식비·교통, 전체 변동 지출) */
  scope: string;
  year: number;
  month: number; // 1~12
  /** 비교 대상 (그 달 또는 평소). 평소 표본이 부족하면 amount null */
  compare: { label: string; amount: number | null };
  current: {
    amount: number;
    count: number;
    entries: { date: string; category: string; amount: number; description: string }[];
  };
  /** 범위 안 카테고리별 이번 달·비교 대상 금액 */
  categories: { category: string; current: number; compare: number | null; count: number }[];
  /** 범위 묶음의 직전 달 합계, 오래된 순 */
  history: { year: number; month: number; amount: number; count: number }[];
  /** 범위 묶음의 평소(중위값). 표본 부족이면 null */
  median: number | null;
};

/** 카테고리 분석 보고서를 텍스트 청크 스트림으로 받는다 (streamedQuery용). */
export async function* streamCategoryAnalysis(
  params: CategoryAnalysisParams
): AsyncGenerator<string> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/analyze-category', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  if (!res.ok) throw aiRequestError(res);

  yield* readSseText(res);
}

// ── 영수증 품목 읽기 (내역 나누기) ──

/** 영수증에서 읽은 품목 1개 (docs/pages/inner/cashbook-split.md 「2단계」). */
export type ReceiptItem = {
  name: string;
  /** 커플 통화의 최소 단위 정수 */
  amount: number;
  /** 목록의 카테고리 이름. 분류하지 못했으면 빈 문자열 */
  category: string;
};

export type ParseReceiptResult = {
  /** 품목을 찾지 못했으면 빈 배열 */
  items: ReceiptItem[];
  /** 영수증의 최종 결제 금액. 읽지 못했으면 null */
  receiptTotal: number | null;
  /** 가계부 통화가 아닌 영수증이면 그 통화. 금액은 그 통화의 1/100 단위(비율로만 쓴다) */
  foreignCurrency?: string;
};

/** 영수증 사진(같은 결제를 나눠 찍은 여러 장 가능)의 품목을 읽어 카테고리를 붙인다. */
export async function parseReceipt(input: {
  /** 영수증 사진 data URL들 — 같은 결제 한 건 */
  images: string[];
  type: CashbookEntryType;
  categories: ParseCategoryInput[];
  /** 나눌 내역의 메모(가맹점 이름 등) */
  description?: string;
}): Promise<ParseReceiptResult> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/parse-receipt', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  if (!res.ok) throw aiRequestError(res);
  return (await res.json()) as ParseReceiptResult;
}
