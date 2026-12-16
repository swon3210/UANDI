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

/** 영수증으로 채운 결과. 남는 금액 줄의 카테고리가 바뀌었을 수 있다(아래 「줄 올리기」). */
type ReceiptDraft = SplitDraft & { remainderCategory: string };

/**
 * 영수증 품목을 나누기 시트의 줄로 묶는다.
 * 원래 카테고리(남는 금액 줄)가 아닌 카테고리마다 추가 줄 하나를 만들고(영수증에 나온 순서), 금액은 품목의 합이다.
 * 원래 카테고리로 분류된 품목과 분류하지 못한 품목(빈 문자열)은 남는 금액 줄에 둔다.
 *
 * 줄 올리기 — `total`(내역 금액)을 넘기면: 남는 금액 줄에 놓인 품목이 하나도 없고 추가 줄만으로 금액이
 * 다 차면(남는 금액 0 이하), 금액이 가장 큰 줄을 남는 금액 줄로 올린다. 카드 내역 줄만 보고 고른 카테고리
 * ("코스트코" → 장보기)가 품목 카테고리(식비·소모품)와 하나도 겹치지 않으면 영수증을 제대로 읽고도
 * 남는 금액이 0이라 나눌 수 없게 되기 때문이다. 올려도 남는 금액이 0 이하면(다른 영수증) 그대로 둔다.
 */
export function draftFromReceiptItems(
  receiptItems: { name: string; amount: number; category: string }[],
  remainderCategory: string,
  total?: number
): ReceiptDraft {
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

  const nothingOnRemainder = items.every((item) => item.category);
  if (total != null && rows.length >= 2 && nothingOnRemainder && splitRemainder(total, rows) <= 0) {
    const largest = rows.reduce((max, row) => ((row.amount ?? 0) > (max.amount ?? 0) ? row : max));
    const rest = rows.filter((row) => row !== largest);
    if (largest.category && splitRemainder(total, rest) > 0) {
      return {
        rows: rest,
        items: reassignSplitItems(items, largest.category, ''),
        remainderCategory: largest.category,
      };
    }
  }
  return { rows, items, remainderCategory };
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

// ── 올릴 때 나눌 영수증 붙이기 (docs/pages/inner/cashbook-split.md 「3단계」) ──

/** 영수증에서 읽은 결과(`POST /api/ai/parse-receipt`, 내역 파싱의 `receipt`) */
export type SplitReceipt = {
  /** 품목. `category`는 목록의 카테고리 이름이고, 분류하지 못했으면 빈 문자열 */
  items: { name: string; amount: number; category: string }[];
  /** 영수증의 최종 결제 금액. 읽지 못했으면 null */
  receiptTotal: number | null;
  /** 가계부 통화가 아닌 영수증이면 그 통화 — 금액은 비율로만 쓴다(`receiptForEntry`) */
  foreignCurrency?: string;
};

/** 미리보기·말랑이 확인 카드의 내역 1건에 붙는 나누기 제안. 직렬화할 수 있는 값만 담는다. */
export type EntrySplitProposal = {
  /** 첫 조각이 남는 금액 줄(그 내역의 카테고리). 합은 내역 금액과 같다 */
  parts: EntrySplitPart[];
  /** 영수증에서 읽은 품목 — 나누기 시트를 다시 열 때 쓴다 */
  items: SplitItem[];
  /** 영수증의 최종 결제 금액. 읽지 못했으면 null */
  receiptTotal: number | null;
  /** 외화 영수증을 내역 금액에 비례해 환산했으면 그 통화(안내용) */
  convertedFrom?: string;
};

/**
 * 영수증의 품목으로 내역의 나누기 제안을 만든다. 나눌 수 없으면 null —
 * 조각이 2개 미만이거나(품목이 전부 같은 카테고리), 줄을 올려도 남는 금액이 0 이하(다른 영수증)인 경우다.
 * 줄을 올렸으면 첫 조각의 카테고리가 내역의 카테고리와 다르다 — `withSplitProposal`이 내역 카테고리를 맞춘다.
 */
export function splitProposalFromReceipt(
  entry: { amount: number; category: string },
  rawReceipt: SplitReceipt
): EntrySplitProposal | null {
  const receipt = receiptForEntry(rawReceipt, entry.amount);
  const draft = draftFromReceiptItems(receipt.items, entry.category, entry.amount);
  const parts = toSplitParts(entry.amount, draft.remainderCategory, draft.rows);
  if (!parts) return null;
  return {
    parts,
    items: draft.items,
    receiptTotal: receipt.receiptTotal,
    ...(receipt.convertedFrom ? { convertedFrom: receipt.convertedFrom } : {}),
  };
}

/**
 * 영수증을 내역 금액에 맞는 금액으로 바꾼다 — docs/pages/inner/cashbook-split.md 「외화 영수증」.
 *
 * 가계부 통화의 영수증은 그대로 돌려준다. 외화 영수증(`foreignCurrency`)은 품목 금액을 **내역 금액에 비례해**
 * 환산한다: 카드에 찍힌 금액에 환율·수수료가 이미 들어 있으므로 환율을 따로 찾지 않는다.
 * 기준은 영수증 합계와 품목 합 중 큰 쪽이다 — 전체 할인으로 품목 합이 합계보다 크면 할인을 품목에 고르게 나누고,
 * 합계가 더 크면(목록에 없는 배송비 등) 그 차액은 남는 금액으로 간다.
 * 환산한 품목의 합이 내역 금액을 넘지 않게 내림한 뒤, 모자란 만큼을 소수 부분이 큰 품목부터 1씩 올린다.
 */
export function receiptForEntry<R extends SplitReceipt>(
  receipt: R,
  entryAmount: number
): Omit<R, 'foreignCurrency'> & { convertedFrom?: string } {
  const { foreignCurrency, ...rest } = receipt;
  if (!foreignCurrency) return rest;
  const itemSum = receipt.items.reduce((sum, item) => sum + item.amount, 0);
  const base = Math.max(receipt.receiptTotal ?? 0, itemSum);
  if (base <= 0 || entryAmount <= 0) return { ...rest, items: [], receiptTotal: null };

  const exact = receipt.items.map((item) => (item.amount * entryAmount) / base);
  const amounts = exact.map(Math.floor);
  const target = Math.round((itemSum * entryAmount) / base);
  let short = target - amounts.reduce((sum, a) => sum + a, 0);
  const byFraction = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const { index } of byFraction) {
    if (short <= 0) break;
    amounts[index] += 1;
    short -= 1;
  }
  return {
    ...rest,
    // 환산하면 0이 되는 품목(아주 작은 금액)은 뺀다
    items: receipt.items
      .map((item, index) => ({ ...item, amount: amounts[index] }))
      .filter((item) => item.amount > 0),
    // 환산한 영수증의 합계는 내역 금액이다(차액 안내를 띄우지 않는다)
    receiptTotal: receipt.receiptTotal != null ? entryAmount : null,
    convertedFrom: foreignCurrency,
  };
}

/**
 * 따로 올린 나눌 영수증을 어느 내역에 쓸지 정한다 — docs/pages/inner/cashbook-split.md 「3단계」.
 *
 * 후보는 지출이고, 송금·카드대금 표시가 없고, 금액이 영수증 합계와 같은 내역이다.
 * 후보가 정확히 한 건일 때만 그 내역에 붙인다. 없거나 여럿이면 붙이지 않고 `unassigned`로 돌려준다
 * (화면이 사용자에게 고르게 한다). 영수증이 없으면 그대로.
 */
export function assignReceipt<
  T extends {
    type: 'income' | 'expense';
    amount: number;
    isTransfer?: boolean;
    isCardPayment?: boolean;
  },
>(
  entries: T[],
  receipt: SplitReceipt | null | undefined
): { entries: (T & { receipt?: SplitReceipt })[]; unassigned: SplitReceipt | null } {
  if (!receipt || receipt.items.length === 0) return { entries, unassigned: null };
  const candidates = entries.flatMap((entry, index) =>
    entry.type === 'expense' &&
    !entry.isTransfer &&
    !entry.isCardPayment &&
    // 외화 영수증은 합계로 내역을 찾을 수 없다 — 사용자가 고른다
    !receipt.foreignCurrency &&
    receipt.receiptTotal != null &&
    entry.amount === receipt.receiptTotal
      ? [index]
      : []
  );
  if (candidates.length !== 1) return { entries, unassigned: receipt };
  return {
    entries: entries.map((entry, index) =>
      index === candidates[0] ? { ...entry, receipt } : entry
    ),
    unassigned: null,
  };
}

/**
 * 내역에 붙은 `receipt`를 화면용 `split`으로 바꾼다. 나눌 수 없는 영수증이면 보통 내역으로 둔다.
 */
export function withSplitProposal<
  T extends {
    amount: number;
    category: string;
    receipt?: SplitReceipt;
  },
>(entry: T): Omit<T, 'receipt'> & { split?: EntrySplitProposal } {
  const { receipt, ...rest } = entry;
  const split = receipt ? splitProposalFromReceipt(entry, receipt) : null;
  if (!split) return rest;
  // 줄을 올려 첫 조각의 카테고리가 달라졌으면 내역 카테고리도 따라간다(품목에서 온 것이라 출처 표시는 뗀다)
  return applySplitChange(
    { ...rest, split } as Omit<T, 'receipt'> & { split: EntrySplitProposal },
    split
  );
}

/**
 * 고르지 못한 영수증을 사용자가 고른 내역에 쓴다. 그 영수증으로 나눌 수 없으면 null
 * (조각이 2개 미만이거나 금액이 맞지 않는 영수증).
 */
export function applyReceiptToEntry<
  T extends {
    amount: number;
    category: string;
    categorySource?: 'ai' | 'hint';
    split?: EntrySplitProposal;
  },
>(entry: T, receipt: SplitReceipt): (T & { split: EntrySplitProposal }) | null {
  const split = splitProposalFromReceipt(entry, receipt);
  return split ? { ...applySplitChange(entry, split), split } : null;
}

/** 영수증을 읽어서 나눈 것인지(손으로 나눈 것이 아닌지) — 품목이 남아 있으면 영수증에서 온 것이다. */
export function isReceiptSplit(split: EntrySplitProposal): boolean {
  return split.items.length > 0;
}

/**
 * 카드의 내역을 수정 시트로 고친 뒤에도 남길 표시.
 * - 카테고리 출처: 카테고리를 바꿨으면 사용자가 정한 것이므로 뗀다. 금액·날짜·메모만 고쳤으면 유지한다
 * - 나누기: 금액이나 카테고리를 바꾸면 조각의 합이 맞지 않으므로 푼다
 */
export function keptAfterEdit(
  prev: {
    amount: number;
    category: string;
    categorySource?: 'ai' | 'hint';
    split?: EntrySplitProposal;
  },
  edited: { amount: number; category: string }
): { categorySource?: 'ai' | 'hint'; split?: EntrySplitProposal } {
  const sameCategory = edited.category === prev.category;
  return {
    ...(sameCategory && prev.categorySource ? { categorySource: prev.categorySource } : {}),
    ...(sameCategory && prev.split && edited.amount === prev.amount ? { split: prev.split } : {}),
  };
}

/** 이 카드를 추가하면 저장되는 내역 수 — 나눠진 카드는 조각 수만큼이다. */
export function savedEntryCount(entry: { split?: EntrySplitProposal }): number {
  return entry.split ? entry.split.parts.length : 1;
}

type SplittableDraft = {
  type: 'income' | 'expense';
  amount: number;
  category: string;
  description: string;
  date: string;
  categorySource?: 'ai' | 'hint';
  split?: EntrySplitProposal;
};

/** 저장용 초안. 나눠진 조각에는 `splitGroup`이 붙는다. */
type ExpandedEntryDraft = Omit<SplittableDraft, 'split'> & {
  splitGroup?: { id: string; total: number };
};

/**
 * 카드 1건을 저장할 내역 초안으로 편다. 나눠진 카드는 조각마다 1건이 되고 같은 `splitGroup`을 가진다
 * (`total`은 나누기 전 금액). 첫 조각(원래 카테고리)만 카테고리 출처를 물려받는다.
 */
export function expandSplitEntry(
  entry: SplittableDraft,
  newGroupId: () => string = () => crypto.randomUUID()
): ExpandedEntryDraft[] {
  const { split, type, amount, category, description, date, categorySource } = entry;
  const source = categorySource ? { categorySource } : {};
  if (!split) return [{ type, amount, category, description, date, ...source }];
  const splitGroup = { id: newGroupId(), total: amount };
  return split.parts.map((part, index) => ({
    type,
    amount: part.amount,
    category: part.category,
    description,
    date,
    splitGroup,
    ...(index === 0 && part.category === category ? source : {}),
  }));
}

/** 나누기 시트의 카테고리 선택지 — 내역과 같은 구분, 수정 시트의 칩과 같은 순서(세부 구분 → 정렬 순서), 이름 중복 제거. */
export function splitCategoryNames(
  categories: { name: string; group: string; subGroup: string; sortOrder: number }[],
  type: 'income' | 'expense',
  subGroupOrder: readonly string[]
): string[] {
  return [
    ...new Set(
      categories
        .filter((c) => c.group === type)
        .sort(
          (a, b) =>
            subGroupOrder.indexOf(a.subGroup) - subGroupOrder.indexOf(b.subGroup) ||
            a.sortOrder - b.sortOrder
        )
        .map((c) => c.name)
    ),
  ];
}

/**
 * 카드 내역의 나누기 제안을 바꾼다. `split`이 null이면 나누지 않는다(보통 내역 한 건).
 * 남는 금액 줄의 카테고리를 바꿨으면 내역의 카테고리도 따라가고, 사용자가 정한 것이 되므로 카테고리 출처를 뗀다.
 */
export function applySplitChange<
  T extends { category: string; categorySource?: 'ai' | 'hint'; split?: EntrySplitProposal },
>(entry: T, split: EntrySplitProposal | null): T {
  const next = { ...entry };
  if (!split) {
    delete next.split;
    return next;
  }
  next.split = split;
  const category = split.parts[0].category;
  if (category !== entry.category) {
    next.category = category;
    delete next.categorySource;
  }
  return next;
}
