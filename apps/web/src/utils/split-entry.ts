import type { EntrySplitPart } from '@/types';

/** 나누기 시트의 추가 줄 한 개. 아직 채우지 않은 값은 비어 있다. */
export type SplitRowDraft = {
  category: string;
  amount?: number;
};

/** 원래 금액에서 추가 줄에 적은 금액을 뺀 나머지. 비어 있는 줄은 0으로 본다. */
export function splitRemainder(total: number, rows: SplitRowDraft[]): number {
  return total - rows.reduce((sum, row) => sum + (row.amount ?? 0), 0);
}

/**
 * 나누기 시트의 입력을 저장할 조각 목록으로 바꾼다. 아직 저장할 수 없으면 null.
 * 첫 조각은 남는 금액 줄(원래 카테고리)이고, 그 뒤로 추가 줄이 순서대로 온다.
 *
 * 저장할 수 있는 조건(docs/pages/inner/cashbook-split.md):
 * - 추가 줄이 하나 이상이고, 줄마다 카테고리와 0보다 큰 정수 금액이 있다
 * - 남는 금액이 0보다 크다
 * - 카테고리가 서로 겹치지 않는다
 */
export function toSplitParts(
  total: number,
  remainderCategory: string,
  rows: SplitRowDraft[]
): EntrySplitPart[] | null {
  if (rows.length === 0 || !remainderCategory) return null;
  const remainder = splitRemainder(total, rows);
  if (remainder <= 0) return null;

  const parts: EntrySplitPart[] = [{ category: remainderCategory, amount: remainder }];
  for (const row of rows) {
    if (!row.category || !row.amount || row.amount <= 0 || !Number.isInteger(row.amount)) {
      return null;
    }
    parts.push({ category: row.category, amount: row.amount });
  }
  const names = new Set(parts.map((p) => p.category));
  return names.size === parts.length ? parts : null;
}
