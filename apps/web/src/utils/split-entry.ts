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

// ── 영수증으로 채우기 (docs/pages/inner/cashbook-split.md 「2단계」) ──

/** 영수증에서 읽은 품목. `category`가 빈 문자열이면 남는 금액 줄에 놓인 것이다. */
export type SplitItem = {
  id: string;
  name: string;
  amount: number;
  /** 품목이 놓인 추가 줄의 카테고리. 남는 금액 줄이면 빈 문자열 */
  category: string;
};

/** 시트가 함께 움직이는 값 — 추가 줄과 품목 */
export type SplitDraft = {
  rows: SplitRowDraft[];
  items: SplitItem[];
};

/**
 * 영수증 품목을 나누기 시트의 줄로 묶는다.
 * 원래 카테고리(남는 금액 줄)가 아닌 카테고리마다 추가 줄 하나를 만들고(영수증에 나온 순서), 금액은 품목의 합이다.
 * 원래 카테고리로 분류된 품목과 분류하지 못한 품목(빈 문자열)은 남는 금액 줄에 둔다.
 */
export function draftFromReceiptItems(
  receiptItems: { name: string; amount: number; category: string }[],
  remainderCategory: string
): SplitDraft {
  const rows: SplitRowDraft[] = [];
  const items = receiptItems.map((item, index): SplitItem => {
    const category = item.category === remainderCategory ? '' : item.category;
    if (category) {
      const row = rows.find((r) => r.category === category);
      if (row) row.amount = (row.amount ?? 0) + item.amount;
      else rows.push({ category, amount: item.amount });
    }
    return { id: `item-${index}`, name: item.name, amount: item.amount, category };
  });
  return { rows, items };
}

/**
 * 품목 하나를 다른 카테고리로 옮긴다. 옮긴 금액만큼 원래 줄에서 빼고 옮겨 간 줄에 더한다.
 * - 옮겨 갈 카테고리가 남는 금액 줄이면 원래 줄에서 빼기만 한다(남는 금액은 자동으로 늘어난다)
 * - 옮겨 갈 카테고리의 줄이 없으면 맨 뒤에 새로 만든다
 * - 금액이 0 이하가 된 줄은, 품목이 남아 있으면 남은 품목의 합으로 맞추고(금액을 손으로 줄여 둔 경우)
 *   품목이 없으면 지운다
 */
export function moveSplitItem(
  draft: SplitDraft,
  itemId: string,
  targetCategory: string,
  remainderCategory: string
): SplitDraft {
  const item = draft.items.find((i) => i.id === itemId);
  if (!item) return draft;
  const from = item.category;
  const to = targetCategory === remainderCategory ? '' : targetCategory;
  if (from === to) return draft;

  const items = draft.items.map((i) => (i.id === itemId ? { ...i, category: to } : i));
  let rows = draft.rows.map((row) => ({ ...row }));

  if (from) {
    const source = rows.find((r) => r.category === from);
    if (source) {
      const left = (source.amount ?? 0) - item.amount;
      const stayed = items.filter((i) => i.category === from);
      if (left > 0) source.amount = left;
      else if (stayed.length > 0) source.amount = stayed.reduce((sum, i) => sum + i.amount, 0);
      else rows = rows.filter((r) => r !== source);
    }
  }
  if (to) {
    const target = rows.find((r) => r.category === to);
    if (target) target.amount = (target.amount ?? 0) + item.amount;
    else rows.push({ category: to, amount: item.amount });
  }
  return { rows, items };
}

/** 줄의 카테고리를 바꾸면 그 줄의 품목도 따라간다. 줄을 지울 때는 `to`를 빈 문자열로 넘긴다(남는 금액 줄로). */
export function reassignSplitItems(items: SplitItem[], from: string, to: string): SplitItem[] {
  if (!from) return items;
  return items.map((item) => (item.category === from ? { ...item, category: to } : item));
}
