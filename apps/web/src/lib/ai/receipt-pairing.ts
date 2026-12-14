import dayjs from 'dayjs';
import type { ImageKind, ParseCategory, ParsedEntry, SourceKind } from './parse-entries-core';
import {
  buildMockReceiptResponse,
  categoriesForType,
  MAX_RECEIPT_IMAGES,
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
  /** 요청의 첨부 순번. 없으면 첫 내역의 sourceIndex로 본다(내역이 없는 첨부는 순번을 알 수 없다) */
  attachmentIndex?: number;
};

export type ReceiptPair = {
  /** 카드·계좌 내역과 금액이 맞은 영수증 첨부(기준 장)의 결과 순번 */
  receiptResult: number;
  /** 같은 영수증을 나눠 찍은 나머지 장들의 결과 순번(없으면 빈 배열) */
  extraResults: number[];
  /** 이 영수증의 이미지 첨부 순번들(요청의 images 배열 기준, 올린 순서). 기준 장 + 나머지 장 */
  imageIndexes: number[];
  /** 짝지어진 카드·계좌 내역의 위치 */
  statementResult: number;
  statementEntry: number;
};

/**
 * 영수증으로 보이는 첨부와, 다른 첨부의 카드·계좌 내역 중 같은 결제를 찾는다.
 *
 * - 영수증 후보: 이미지 첨부(PDF 쪽 제외)이고, 모델이 카드·계좌 내역이 아니라고 봤고(unknown), 내역이 정확히 1건
 * - 짝: 카드·계좌 내역으로 판별된(또는 사용자가 종류를 고른) 다른 첨부의 내역 중 구분·금액이 같고 날짜가 하루 이내.
 *   송금·카드대금 표시가 붙은 내역은 제외. 같은 날짜를 먼저, 그다음 앞에 나온 것. 내역 1건은 영수증 하나하고만 짝짓는다
 * - 여러 장짜리 영수증(긴 주문 내역을 나눠 캡처): 올린 순서로 이어진 영수증류 이미지 묶음 안에 짝지어진 장이
 *   **하나뿐**이면, 묶음의 나머지 장을 그 영수증의 나머지 장으로 본다(`attachReceiptPages`)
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

  const indexOf = (result: AttachmentResult) =>
    result.attachmentIndex ?? result.entries[0]?.sourceIndex;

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
      extraResults: [],
      imageIndexes: [receipt.sourceIndex as number],
      statementResult,
      statementEntry,
    });
  });
  return attachReceiptPages(results, pairs, { imageCount, indexOf });
}

/**
 * 짝지어진 영수증에 같은 영수증의 나머지 장을 붙인다.
 *
 * 영수증류 이미지 = 이미지 첨부이고, 카드·계좌 내역이 아니며(unknown), 내역이 1건 이하인 것.
 * 올린 순서로 이어진 영수증류 이미지 묶음에 짝지어진 장이 하나뿐일 때만, 묶음의 다른 장 가운데
 * 내역이 없거나 "구분이 같고 금액이 기준 장 이하"인 것을 나머지 장으로 본다(최대 MAX_RECEIPT_IMAGES장).
 * 짝지어진 장이 둘 이상인 묶음은 어느 장이 어느 영수증인지 알 수 없어 건드리지 않는다.
 */
function attachReceiptPages(
  results: AttachmentResult[],
  pairs: ReceiptPair[],
  options: { imageCount: number; indexOf: (result: AttachmentResult) => number | undefined }
): ReceiptPair[] {
  const { imageCount, indexOf } = options;
  // 첨부 순번 → 결과 순번 (영수증류 이미지만)
  const pageAt = new Map<number, number>();
  results.forEach((result, resultIndex) => {
    const index = indexOf(result);
    if (index === undefined || index >= imageCount) return;
    if (result.sourceKind !== 'unknown' || result.entries.length > 1) return;
    pageAt.set(index, resultIndex);
  });
  const anchorOf = new Map(pairs.map((pair) => [pair.receiptResult, pair]));

  return pairs.map((pair) => {
    const anchorIndex = pair.imageIndexes[0];
    // 기준 장에서 앞뒤로 이어지는 묶음
    let start = anchorIndex;
    while (pageAt.has(start - 1)) start -= 1;
    let end = anchorIndex;
    while (pageAt.has(end + 1)) end += 1;
    const run = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    const anchorsInRun = run.filter((index) => anchorOf.has(pageAt.get(index) as number));
    if (anchorsInRun.length !== 1) return pair;

    const anchor = results[pair.receiptResult].entries[0];
    const extras = run
      .filter((index) => index !== anchorIndex)
      .filter((index) => {
        const entry = results[pageAt.get(index) as number].entries[0];
        return !entry || (entry.type === anchor.type && entry.amount <= anchor.amount);
      })
      .slice(0, MAX_RECEIPT_IMAGES - 1);
    if (extras.length === 0) return pair;
    return {
      ...pair,
      extraResults: extras.map((index) => pageAt.get(index) as number),
      imageIndexes: [anchorIndex, ...extras].sort((a, b) => a - b),
    };
  });
}

/**
 * 읽은 품목을 카드·계좌 내역 쪽에 붙이고 영수증에서 나온 내역을 뺀다.
 * 여러 장짜리 영수증이면 나머지 장에서 나온 내역도 함께 뺀다.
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
    [pair.receiptResult, ...pair.extraResults].forEach((index) => {
      next[index].entries = [];
    });
  });
  return next;
}

/**
 * 목(USE_AI_MOCK) 전용. 글에 '영수증첨부'가 있고 첨부가 2개 이상이면 첫 첨부의 내역을
 * 코스트코 140,000원(품목 5개)으로 바꾸고, 마지막 첨부(영수증)의 내역을 뺀다.
 * 글에 '여러장'도 있으면 첫 첨부 뒤의 첨부를 모두 같은 영수증의 장으로 보고 뺀다.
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
    if (text.includes('여러장') && entry.sourceIndex !== undefined && entry.sourceIndex > 0)
      return [];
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
