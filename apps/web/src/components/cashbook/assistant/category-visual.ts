import type { CashbookCategory, CashbookEntryType } from '@/types';

/** 카드가 아이콘·색을 찾는 데 쓰는 카테고리의 최소 모양 */
export type CategoryVisualSource = Pick<CashbookCategory, 'name' | 'group' | 'icon' | 'color'>;

const FALLBACK_COLOR = '#78909C';

/**
 * 내역은 카테고리를 이름으로만 가리킨다. 같은 구분(지출/수입)에서 이름이 같은 첫 카테고리의
 * 아이콘·색을 쓰고, 없으면(지워진 카테고리 등) 회색 기본값을 쓴다.
 */
export function findCategoryVisual(
  categories: CategoryVisualSource[],
  name: string,
  type: CashbookEntryType
): { icon: string; color: string } {
  const match = categories.find((c) => c.name === name && c.group === type);
  return { icon: match?.icon ?? '', color: match?.color ?? FALLBACK_COLOR };
}
