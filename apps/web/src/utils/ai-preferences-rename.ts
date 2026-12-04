import type { AiPreferences } from '@uandi/ui';
import type { CashbookCategory } from '@/types';

/**
 * 카테고리 이름이 바뀌었을 때 AI 설정이 따라가야 하는지 판단한다.
 *
 * AI 설정(분류 규칙·현금흐름 예측 제외 목록)은 카테고리를 **이름**으로 가리킨다. 그래서 이름을 바꾸면
 * 그 이름을 쓰던 규칙이 끊긴다. 다만 같은 이름의 카테고리가 다른 구분에 하나 더 있으면
 * (기본 카테고리의 '식비'는 공통·각자에 하나씩 있다) 옛 이름이 여전히 살아 있으므로 바꾸지 않는다.
 *
 * @returns 따라 바꿀 이름 쌍. 바꿀 필요가 없으면 null
 */
export function categoryRenameToFollow(
  categoriesBefore: Pick<CashbookCategory, 'id' | 'name'>[],
  categoryId: string,
  newName: string | undefined
): { from: string; to: string } | null {
  if (newName === undefined) return null;
  const target = categoriesBefore.find((c) => c.id === categoryId);
  const to = newName.trim();
  if (!target || !to || target.name === to) return null;
  const stillUsed = categoriesBefore.some((c) => c.id !== categoryId && c.name === target.name);
  return stillUsed ? null : { from: target.name, to };
}

/**
 * AI 설정에서 옛 카테고리 이름을 새 이름으로 바꾼다. 바뀐 것이 없으면 null(저장할 필요 없음).
 * 원본은 건드리지 않는다.
 */
export function renameCategoryInAiPreferences(
  prefs: AiPreferences,
  from: string,
  to: string
): AiPreferences | null {
  const rules = prefs.parseEntries.categoryRules;
  const excluded = prefs.cashflowPrediction.excludedCategories;
  const touchesRules = rules.some((r) => r.category === from);
  const touchesExcluded = excluded.includes(from);
  if (!touchesRules && !touchesExcluded) return null;

  return {
    ...prefs,
    parseEntries: {
      ...prefs.parseEntries,
      categoryRules: rules.map((r) => (r.category === from ? { ...r, category: to } : r)),
    },
    cashflowPrediction: {
      ...prefs.cashflowPrediction,
      // 새 이름이 이미 목록에 있으면 겹치지 않게 하나만 남긴다
      excludedCategories: [...new Set(excluded.map((c) => (c === from ? to : c)))],
    },
  };
}
