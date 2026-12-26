import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import {
  getCategories,
  addCategory,
  updateCategory,
  deleteCategory,
  initDefaultCategories,
  type CategoryUpdate,
} from '@/services/cashbook-categories';
import { AI_PREFERENCES_QUERY_KEY } from '@/hooks/useAiPreferences';
import { trackFeature } from '@/lib/analytics';
import { followCategoryRename } from '@/services/ai-preferences';
import type { CashbookCategory, CategoryGroup } from '@/types';
import { categoryRenameToFollow } from '@/utils/ai-preferences-rename';

export const CASHBOOK_CATEGORIES_QUERY_KEY = 'cashbookCategories';
const QUERY_KEY = CASHBOOK_CATEGORIES_QUERY_KEY;

export function useCashbookCategories(coupleId: string | null) {
  return useQuery({
    queryKey: [QUERY_KEY, coupleId],
    queryFn: () => getCategories(coupleId!),
    enabled: !!coupleId,
  });
}

export function filterCategoriesByGroup(
  categories: CashbookCategory[] | undefined,
  group: CategoryGroup
) {
  if (!categories) return [];
  return categories.filter((c) => c.group === group);
}

export function useAddCategory(coupleId: string | null) {
  const t = useTranslations('cashbook.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<CashbookCategory, 'id' | 'coupleId' | 'createdAt'>) =>
      addCategory(coupleId!, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] }),
    onError: () => toast.error(t('categoryAddFailed')),
  });
}

export function useUpdateCategory(coupleId: string | null) {
  const t = useTranslations('cashbook.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, data }: { categoryId: string; data: CategoryUpdate }) => {
      const before =
        qc.getQueryData<CashbookCategory[]>([QUERY_KEY, coupleId]) ??
        (await getCategories(coupleId!));
      await updateCategory(coupleId!, categoryId, data);
      // 규칙 따라가기는 기다리지 않는다: 편집 창은 카테고리 저장만 끝나면 닫는다
      const rename = categoryRenameToFollow(before, categoryId, data.name);
      if (rename) void followRenameInAiPreferences(qc, coupleId, rename);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] }),
    onError: () => toast.error(t('categoryUpdateFailed')),
  });
}

/**
 * 이름을 바꾼 카테고리를 가리키던 AI 설정(분류 규칙 등)도 새 이름으로 바꾼다.
 * 카테고리 수정은 이미 끝났으므로 여기서 실패해도 수정 자체를 실패로 돌리지 않는다.
 */
export async function followRenameInAiPreferences(
  qc: QueryClient,
  coupleId: string | null,
  rename: { from: string; to: string }
): Promise<void> {
  try {
    const saved = await followCategoryRename(rename.from, rename.to);
    if (saved) qc.setQueryData([AI_PREFERENCES_QUERY_KEY, coupleId], saved);
  } catch (error) {
    console.error('[categories] following rename in AI settings failed:', error);
  }
}

export function useDeleteCategory(coupleId: string | null) {
  const t = useTranslations('cashbook.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (categoryId: string) => deleteCategory(coupleId!, categoryId),
    onSuccess: () => {
      trackFeature('category', 'screen');
      return qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] });
    },
    onError: () => toast.error(t('categoryDeleteFailed')),
  });
}

export function useInitDefaultCategories(coupleId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => initDefaultCategories(coupleId!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] }),
  });
}
