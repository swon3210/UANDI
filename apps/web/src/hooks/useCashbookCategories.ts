import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
import type { CashbookCategory, CategoryGroup } from '@/types';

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
    mutationFn: ({ categoryId, data }: { categoryId: string; data: CategoryUpdate }) =>
      updateCategory(coupleId!, categoryId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] }),
    onError: () => toast.error(t('categoryUpdateFailed')),
  });
}

export function useDeleteCategory(coupleId: string | null) {
  const t = useTranslations('cashbook.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (categoryId: string) => deleteCategory(coupleId!, categoryId),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] }),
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
