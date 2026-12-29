import type { CashbookCategory, CategorySubGroup } from '@/types';
import { RECURRENCE_SUBGROUPS } from '@/constants/default-categories';

/** 편집한 카테고리를 저장하면 지난 내역과 다른 설정에 생기는 일 */
export type CategoryEditImpact = {
  /** 이름이 바뀜: 지난 내역은 옛 이름에 남아 미분류가 된다 */
  renamed: boolean;
  /** 저축·투자의 이름이 바뀜: 미분류가 된 지난 내역이 지출로 잡힌다 */
  renamedFromSaving: boolean;
  /** 지난 내역이 지출 합계에서 빠지거나(`out`) 들어간다(`in`) */
  spendingTotal: 'out' | 'in' | null;
  /** 구분을 따라 함께 옮겨지는 하위 카테고리 이름 */
  movedChildNames: string[];
  /** 정기 발생을 둘 수 없는 구분이라 정해 둔 것이 꺼진다 */
  clearsRecurrence: boolean;
};

/**
 * 내역은 카테고리를 이름으로만 가리킨다. 그래서 이름을 바꾸면 지난 내역이 떨어져 나가고,
 * 구분만 바꾸면 지난 내역까지 새 구분으로 집계된다(docs/pages/inner/cashbook-saving.md).
 */
export function categoryEditImpact(
  category: CashbookCategory,
  childCategories: CashbookCategory[],
  next: { name: string; subGroup: CategorySubGroup }
): CategoryEditImpact {
  const name = next.name.trim();
  const renamed = name !== '' && name !== category.name;
  const moved = next.subGroup !== category.subGroup;
  const movedChildren = moved ? childCategories : [];
  return {
    renamed,
    renamedFromSaving: renamed && category.subGroup === 'saving',
    spendingTotal:
      !moved || renamed
        ? null
        : next.subGroup === 'saving'
          ? 'out'
          : category.subGroup === 'saving'
            ? 'in'
            : null,
    movedChildNames: movedChildren.map((c) => c.name),
    clearsRecurrence:
      moved &&
      !RECURRENCE_SUBGROUPS.includes(next.subGroup) &&
      [category, ...movedChildren].some((c) => c.recurrence?.enabled),
  };
}
