import { z } from 'zod';
import type { CashbookCategory, CategoryGroup, CategorySubGroup } from '@/types';

/** 카테고리 이름 최대 길이 (AI 파싱 입력 정리 기준과 같다) */
export const CATEGORY_NAME_MAX = 60;
export const CATEGORY_DESCRIPTION_MAX = 140;
export const CATEGORY_EXAMPLE_MAX_LENGTH = 20;
export const CATEGORY_EXAMPLES_MAX = 8;

/** 구분(subGroup)이 속하는 수입/지출 */
export const SUB_GROUP_PARENT: Record<CategorySubGroup, CategoryGroup> = {
  regular_income: 'income',
  irregular_income: 'income',
  fixed_expense: 'expense',
  variable_common: 'expense',
  variable_personal: 'expense',
};

/**
 * 사람이 폼으로 확인하지 않은 카테고리 입력(말랑이 대화)의 형식 검증.
 * 정기 발생(recurrence)은 폼 전용이라 여기에 없다.
 */
export const categoryDraftSchema = z.object({
  name: z.string().trim().min(1).max(CATEGORY_NAME_MAX),
  subGroup: z.enum([
    'regular_income',
    'irregular_income',
    'fixed_expense',
    'variable_common',
    'variable_personal',
  ]),
  /** 부모 카테고리 id. 값이 있으면 하위 카테고리로 만들고 구분은 부모 것을 따른다 */
  parentCategoryId: z.string().min(1).nullable(),
  icon: z.string().min(1),
  color: z.string().min(1),
  description: z.string().trim().max(CATEGORY_DESCRIPTION_MAX),
  examples: z
    .array(z.string().trim().min(1).max(CATEGORY_EXAMPLE_MAX_LENGTH))
    .max(CATEGORY_EXAMPLES_MAX),
});

export type CategoryDraft = z.infer<typeof categoryDraftSchema>;

export type CategoryPlacementError = 'PARENT_NOT_FOUND' | 'PARENT_IS_CHILD' | 'DUPLICATE_NAME';

export type CategoryPlacement = {
  group: CategoryGroup;
  subGroup: CategorySubGroup;
  parentCategoryId: string | null;
  sortOrder: number;
};

/**
 * 새 카테고리가 놓일 자리(수입/지출·구분·부모·정렬 순서)를 정한다.
 * - 부모가 있으면 부모의 group/subGroup을 그대로 따른다(자식은 부모와 같은 축)
 * - 정렬 순서는 같은 자리의 형제 수 = 맨 뒤
 * 부모가 없거나 부모가 이미 자식이면 오류 코드를 돌려준다(계층은 2단계까지).
 */
export function placeNewCategory(
  categories: CashbookCategory[],
  input: { subGroup: CategorySubGroup; parentCategoryId: string | null }
): { ok: true; placement: CategoryPlacement } | { ok: false; error: CategoryPlacementError } {
  if (input.parentCategoryId === null) {
    const group = SUB_GROUP_PARENT[input.subGroup];
    return {
      ok: true,
      placement: {
        group,
        subGroup: input.subGroup,
        parentCategoryId: null,
        sortOrder: categories.filter((c) => c.group === group && c.parentCategoryId === null)
          .length,
      },
    };
  }

  const parent = categories.find((c) => c.id === input.parentCategoryId);
  if (!parent) return { ok: false, error: 'PARENT_NOT_FOUND' };
  if (parent.parentCategoryId !== null) return { ok: false, error: 'PARENT_IS_CHILD' };
  return {
    ok: true,
    placement: {
      group: parent.group,
      subGroup: parent.subGroup,
      parentCategoryId: parent.id,
      sortOrder: categories.filter((c) => c.parentCategoryId === parent.id).length,
    },
  };
}

/**
 * 같은 자리에 같은 이름의 카테고리가 있는지 (서비스 `addCategory`/`updateCategory`와 같은 규칙).
 * 부모끼리는 같은 group + subGroup 안에서, 자식끼리는 같은 부모 안에서만 겹친다.
 * @param excludeId 수정 중인 카테고리 자신
 */
export function findCategoryNameConflict(
  categories: CashbookCategory[],
  target: { name: string } & Omit<CategoryPlacement, 'sortOrder'>,
  excludeId?: string
): CashbookCategory | null {
  const name = target.name.trim();
  return (
    categories.find((c) => {
      if (c.id === excludeId || c.name !== name) return false;
      if (c.parentCategoryId !== target.parentCategoryId) return false;
      if (target.parentCategoryId !== null) return true;
      return c.group === target.group && c.subGroup === target.subGroup;
    }) ?? null
  );
}

/**
 * 검증된 초안을 `addCategory`에 넘길 데이터로 만든다.
 * 자리를 정할 수 없거나 같은 자리에 같은 이름이 있으면 오류 코드를 돌려준다.
 */
export function buildNewCategory(
  categories: CashbookCategory[],
  draft: CategoryDraft
):
  | { ok: true; data: Omit<CashbookCategory, 'id' | 'coupleId' | 'createdAt'> }
  | { ok: false; error: CategoryPlacementError } {
  const placed = placeNewCategory(categories, draft);
  if (!placed.ok) return placed;
  if (findCategoryNameConflict(categories, { name: draft.name, ...placed.placement })) {
    return { ok: false, error: 'DUPLICATE_NAME' };
  }
  return {
    ok: true,
    data: {
      ...placed.placement,
      name: draft.name,
      icon: draft.icon,
      color: draft.color,
      isDefault: false,
      description: draft.description,
      examples: draft.examples,
    },
  };
}
