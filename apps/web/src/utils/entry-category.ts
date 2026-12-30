import type { CashbookCategory, CashbookEntry } from '@/types';

/**
 * 내역 → 카테고리 찾기. 내역은 카테고리를 이름으로 가리키고 이름은 수입/지출 안에서만 하나라,
 * 수입 "투자"와 지출 "투자"가 섞이지 않게 타입까지 함께 본다.
 */
export type EntryCategoryMap = ReadonlyMap<string, CashbookCategory>;

const keyOf = (group: string, name: string) => `${group}:${name}`;

export function buildEntryCategoryMap(
  categories: readonly CashbookCategory[] | undefined
): EntryCategoryMap {
  return new Map((categories ?? []).map((c) => [keyOf(c.group, c.name), c]));
}

export function entryCategoryOf(
  map: EntryCategoryMap,
  entry: Pick<CashbookEntry, 'type' | 'category'>
): CashbookCategory | undefined {
  return map.get(keyOf(entry.type, entry.category));
}
