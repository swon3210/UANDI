import dayjs from 'dayjs';
import type { ImageKind, ParseCategory, ParsedEntry, SourceKind } from './parse-entries-core';
import {
  buildMockReceiptResponse,
  categoriesForType,
  type ParseReceiptOutput,
} from './parse-receipt-core';

/**
 * 카드(계좌) 내역과 영수증을 함께 올렸을 때 같은 결제를 짝짓는다
 * — docs/pages/inner/cashbook-split.md 「3단계」.
 */

/** 한 요청에서 품목까지 읽는 영수증 수 상한(영수증마다 모델 호출이 한 번 더 든다). */
export const MAX_RECEIPT_PAIRS = 3;

/** 첨부 1개를 읽은 결과 */
export type AttachmentResult = {
  entries: ParsedEntry[];
  /** 모델이 판별한 첨부의 종류 */
  sourceKind: SourceKind | null;
};

export type ReceiptPair = {
  /** 영수증 첨부의 결과 순번 */
  receiptResult: number;
  /** 영수증 이미지의 첨부 순번(요청의 images 배열 기준) */
  imageIndex: number;
  /** 짝지어진 카드·계좌 내역의 위치 */
  statementResult: number;
  statementEntry: number;
};

/**
 * 영수증으로 보이는 첨부와, 다른 첨부의 카드·계좌 내역 중 같은 결제를 찾는다.
 *
 * - 영수증 후보: 이미지 첨부(PDF 쪽 제외)이고, 모델이 카드·계좌 내역이 아니라고 봤고(unknown), 내역이 정확히 1건
 * - 짝: 카드·계좌 내역으로 판별된(또는 사용자가 종류를 고른) 다른 첨부의 내역 중 구분·금액이 같고 날짜가 하루 이내.
 *   송금·카드대금 표시가 붙은 내역은 제외. 같은 날짜를 먼저, 그다음 앞에 나온 것. 내역 1건은 영수증 1장하고만 짝짓는다
 */
export function findReceiptPairs(
  results: AttachmentResult[],
  options: { imageCount: number; imageKind?: ImageKind; maxPairs?: number }
): ReceiptPair[] {
  const { imageCount, imageKind, maxPairs = MAX_RECEIPT_PAIRS } = options;
  const isReceipt = (result: AttachmentResult) => {
    const index = result.entries[0]?.sourceIndex;
    return (
      result.sourceKind === 'unknown' &&
      result.entries.length === 1 &&
      index !== undefined &&
      index < imageCount
    );
  };
  const isStatement = (result: AttachmentResult) =>
    !isReceipt(result) &&
    (imageKind !== undefined || result.sourceKind === 'card' || result.sourceKind === 'account');

  const taken = new Set<string>();
  const pairs: ReceiptPair[] = [];
  results.forEach((result, receiptResult) => {
    if (pairs.length >= maxPairs || !isReceipt(result)) return;
    const receipt = result.entries[0];
    let best: { statementResult: number; statementEntry: number; dayGap: number } | null = null;
    results.forEach((other, statementResult) => {
      if (statementResult === receiptResult || !isStatement(other)) return;
      other.entries.forEach((entry, statementEntry) => {
        if (taken.has(`${statementResult}:${statementEntry}`)) return;
        if (entry.isTransfer || entry.isCardPayment) return;
        if (entry.type !== receipt.type || entry.amount !== receipt.amount) return;
        const dayGap = Math.abs(dayjs(entry.date).diff(dayjs(receipt.date), 'day'));
        if (!(dayGap <= 1)) return;
        if (!best || dayGap < best.dayGap) best = { statementResult, statementEntry, dayGap };
      });
    });
    if (!best) return;
    const { statementResult, statementEntry } = best;
    taken.add(`${statementResult}:${statementEntry}`);
    pairs.push({
      receiptResult,
      imageIndex: receipt.sourceIndex as number,
      statementResult,
      statementEntry,
    });
  });
  return pairs;
}

/**
 * 읽은 품목을 카드·계좌 내역 쪽에 붙이고 영수증에서 나온 내역을 뺀다.
 * 품목을 읽지 못한 짝(null·빈 품목)은 건드리지 않는다 — 영수증 쪽 내역이 이전처럼 "겹쳐 찍힘"으로 남는다.
 */
export function applyReceiptPairs<T extends AttachmentResult>(
  results: T[],
  pairs: ReceiptPair[],
  receipts: (ParseReceiptOutput | null)[]
): T[] {
  const next = results.map((result) => ({ ...result, entries: [...result.entries] }));
  pairs.forEach((pair, index) => {
    const receipt = receipts[index];
    if (!receipt || receipt.items.length === 0) return;
    const statement = next[pair.statementResult];
    statement.entries[pair.statementEntry] = {
      ...statement.entries[pair.statementEntry],
      receipt: { items: receipt.items, receiptTotal: receipt.receiptTotal },
    };
    next[pair.receiptResult].entries = [];
  });
  return next;
}

/**
 * 목(USE_AI_MOCK) 전용. 글에 '영수증첨부'가 있고 첨부가 2개 이상이면 첫 첨부의 내역을
 * 코스트코 140,000원(품목 5개)으로 바꾸고, 마지막 첨부(영수증)의 내역을 뺀다.
 */
export function applyMockReceiptPairing(
  entries: ParsedEntry[],
  options: {
    text: string | undefined;
    attachmentsCount: number;
    categories: ParseCategory[];
    today: string;
  }
): ParsedEntry[] {
  const { text, attachmentsCount, categories, today } = options;
  if (!text?.includes('영수증첨부') || attachmentsCount < 2) return entries;
  const receipt = buildMockReceiptResponse(categoriesForType(categories, 'expense'), undefined);
  return entries.flatMap((entry): ParsedEntry[] => {
    if (entry.sourceIndex === attachmentsCount - 1) return [];
    if (entry.sourceIndex !== 0) return [entry];
    return [
      {
        type: 'expense',
        amount: 140000,
        category: '식비',
        description: '코스트코',
        date: today,
        confidence: 0.95,
        sourceIndex: 0,
        receipt,
      },
    ];
  });
}
