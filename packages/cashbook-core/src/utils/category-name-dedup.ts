import type { CategoryGroup, CategorySubGroup } from '../types';

export type NameDedupCategory = {
  id: string;
  group: CategoryGroup;
  subGroup: CategorySubGroup;
  name: string;
  parentCategoryId: string | null;
  sortOrder: number;
};

const isAscii = (s: string) => /^[\x20-\x7E]+$/.test(s);

/** 이름을 그대로 지킬 카테고리가 앞에 오도록: 각자보다 공통·고정, 하위보다 상위, 그다음 정렬 순서 */
function keepOrder(a: NameDedupCategory, b: NameDedupCategory): number {
  const personal = (c: NameDedupCategory) => (c.subGroup === 'variable_personal' ? 1 : 0);
  const child = (c: NameDedupCategory) => (c.parentCategoryId === null ? 0 : 1);
  return (
    personal(a) - personal(b) ||
    child(a) - child(b) ||
    a.sortOrder - b.sortOrder ||
    a.id.localeCompare(b.id)
  );
}

function renamed(c: NameDedupCategory, attempt: number): string {
  if (c.subGroup === 'variable_personal' && attempt === 0) {
    return isAscii(c.name) ? `Personal ${c.name.toLowerCase()}` : `개인 ${c.name}`;
  }
  return `${c.name} ${attempt + 2}`;
}

/**
 * 한 커플의 카테고리에서 같은 수입/지출(group) 안에 이름이 겹치는 것을 찾아 새 이름을 정한다.
 *
 * 내역은 카테고리를 이름으로 가리키므로 같은 이름이 둘이면(예전 기본값의 공통 "식비"·각자 "식비")
 * 내역이 어느 쪽인지 구분되지 않는다. 겹치는 묶음에서 하나(공통·상위 우선)는 이름을 지키고
 * 나머지만 바꾼다 — 각자 카테고리는 "개인 식비"(영문 이름은 "Personal food"), 그 밖은 "이름 2".
 * 기존 내역은 옛 이름을 그대로 가지므로 이름을 지킨 쪽에 남는다.
 *
 * `personalOnly`: 각자 카테고리의 "개인 …" 변경만 낸다. 번호가 붙는 이름("결혼 2")은 사용자가 직접 만든
 * 겹침이라 예고 없이 바꾸지 않고 그대로 둔다(겹침은 남는다).
 *
 * @returns 카테고리 id → 새 이름 (바뀌는 카테고리만). 겹침이 없으면 빈 Map (멱등).
 */
export function planCategoryNameDedup(
  categories: readonly NameDedupCategory[],
  { personalOnly = false }: { personalOnly?: boolean } = {}
): Map<string, string> {
  const updates = new Map<string, string>();
  const used = new Set(categories.map((c) => `${c.group}|${c.name}`));
  const byKey = new Map<string, NameDedupCategory[]>();
  for (const c of categories) {
    const key = `${c.group}|${c.name}`;
    byKey.set(key, [...(byKey.get(key) ?? []), c]);
  }

  for (const same of byKey.values()) {
    if (same.length < 2) continue;
    const [, ...rest] = [...same].sort(keepOrder);
    for (const c of rest) {
      let attempt = 0;
      let next = renamed(c, attempt);
      while (used.has(`${c.group}|${next}`)) next = renamed(c, ++attempt);
      if (personalOnly && (c.subGroup !== 'variable_personal' || attempt > 0)) continue;
      used.add(`${c.group}|${next}`);
      updates.set(c.id, next);
    }
  }
  return updates;
}
