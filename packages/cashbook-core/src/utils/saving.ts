import type { CashbookCategory, CashbookEntry } from '../types';

/**
 * 저축·투자 판정과 합계의 단일 기준 (docs/pages/inner/cashbook-saving.md).
 *
 * 내역은 카테고리를 이름으로만 가리키므로 "지출 카테고리 중 구분이 saving 인 것의 이름"으로 판정한다.
 * 삭제·이름 변경으로 찾을 수 없는 카테고리의 내역은 지출로 본다.
 * Functions 는 이 패키지를 쓰지 않아 같은 규칙을 functions/src/notifications 에 따로 둔다.
 */
export function savingCategoryNames(
  categories: readonly Pick<CashbookCategory, 'group' | 'subGroup' | 'name'>[] | undefined
): Set<string> {
  return new Set(
    (categories ?? [])
      .filter((c) => c.group === 'expense' && c.subGroup === 'saving')
      .map((c) => c.name)
  );
}

export function isSavingEntry(
  entry: Pick<CashbookEntry, 'type' | 'category'>,
  savingNames: ReadonlySet<string>
): boolean {
  return entry.type === 'expense' && savingNames.has(entry.category);
}

export type EntryFlows = {
  income: number;
  /** 저축·투자를 뺀 지출 */
  expense: number;
  /** 모은 돈(저축·투자) */
  saving: number;
};

/** 내역 합계를 수입·지출·모은 돈으로 나눈다. */
export function sumEntryFlows(
  entries: readonly Pick<CashbookEntry, 'type' | 'category' | 'amount'>[],
  savingNames: ReadonlySet<string>
): EntryFlows {
  const flows: EntryFlows = { income: 0, expense: 0, saving: 0 };
  for (const entry of entries) {
    if (entry.type === 'income') flows.income += entry.amount;
    else if (isSavingEntry(entry, savingNames)) flows.saving += entry.amount;
    else flows.expense += entry.amount;
  }
  return flows;
}
