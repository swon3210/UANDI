import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import {
  getAnnualPlan,
  createAnnualPlan,
  getPlanItems,
  upsertPlanItem,
  updatePlanItemAmount,
  deletePlanItem,
  bulkUpdatePlanItems,
  getPlanRevisions,
  createPlanRevision,
  getPreviousYearPlan,
  validateAnnualPlan,
  totalsFromItems,
  type AnnualPlanTotals,
  type AnnualPlanValidation,
} from '@/services/annual-plan';
import { trackEvent } from '@/lib/analytics';
import { MONTHLY_BUDGET_QUERY_KEY } from '@/hooks/useMonthlyBudget';
import type { AnnualPlanItem, AnnualPlanRevision, CategoryGroup } from '@/types';

export const ANNUAL_PLAN_QUERY_KEY = 'annualPlan';
export const ANNUAL_PLAN_ITEMS_QUERY_KEY = 'annualPlanItems';
const PLAN_KEY = ANNUAL_PLAN_QUERY_KEY;
const ITEMS_KEY = ANNUAL_PLAN_ITEMS_QUERY_KEY;
const REVISIONS_KEY = 'annualPlanRevisions';
const PREV_YEAR_KEY = 'previousYearPlan';

// ── Queries ──

export function useAnnualPlan(coupleId: string | null, year: number) {
  return useQuery({
    queryKey: [PLAN_KEY, coupleId, year],
    queryFn: () => getAnnualPlan(coupleId!, year),
    enabled: !!coupleId,
  });
}

export function useAnnualPlanItems(coupleId: string | null, planId: string | null) {
  return useQuery({
    queryKey: [ITEMS_KEY, coupleId, planId],
    queryFn: () => getPlanItems(coupleId!, planId!),
    enabled: !!coupleId && !!planId,
  });
}

export function usePreviousYearPlan(coupleId: string | null, year: number) {
  return useQuery({
    queryKey: [PREV_YEAR_KEY, coupleId, year],
    queryFn: () => getPreviousYearPlan(coupleId!, year),
    enabled: !!coupleId,
  });
}

export function useAnnualPlanRevisions(coupleId: string | null, planId: string | null) {
  return useQuery({
    queryKey: [REVISIONS_KEY, coupleId, planId],
    queryFn: () => getPlanRevisions(coupleId!, planId!),
    enabled: !!coupleId && !!planId,
  });
}

// ── Mutations ──

/** 예산 금액이 바뀌면 그 달 예산(대시보드 예산 진행·초과 배너)도 다시 읽게 한다 */
function invalidateMonthlyBudget(qc: QueryClient, coupleId: string | null) {
  qc.invalidateQueries({ queryKey: [MONTHLY_BUDGET_QUERY_KEY, coupleId] });
}

export function useCreateAnnualPlan(coupleId: string | null) {
  const t = useTranslations('cashbook.goals.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ year, createdBy }: { year: number; createdBy: string }) =>
      createAnnualPlan(coupleId!, year, createdBy),
    onSuccess: (_data, variables) => {
      trackEvent('annual_plan_created');
      qc.invalidateQueries({ queryKey: [PLAN_KEY, coupleId, variables.year] });
    },
    onError: () => toast.error(t('createFailed')),
  });
}

export function useUpsertPlanItem(coupleId: string | null, planId: string | null) {
  const t = useTranslations('cashbook.goals.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, data }: { itemId: string; data: Omit<AnnualPlanItem, 'id'> }) =>
      upsertPlanItem(coupleId!, planId!, itemId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ITEMS_KEY, coupleId, planId] });
      invalidateMonthlyBudget(qc, coupleId);
    },
    onError: () => toast.error(t('itemSaveFailed')),
  });
}

export function useUpdatePlanItemAmount(coupleId: string | null, planId: string | null) {
  const t = useTranslations('cashbook.goals.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      data,
    }: {
      itemId: string;
      data: {
        monthlyAmounts?: number[];
        inputMode?: 'regular' | 'irregular';
        baseMonthlyAmount?: number | null;
        annualAmount?: number;
      };
    }) => updatePlanItemAmount(coupleId!, planId!, itemId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ITEMS_KEY, coupleId, planId] });
      invalidateMonthlyBudget(qc, coupleId);
    },
    onError: () => toast.error(t('amountFailed')),
  });
}

export function useDeletePlanItem(coupleId: string | null, planId: string | null) {
  const t = useTranslations('cashbook.goals.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => deletePlanItem(coupleId!, planId!, itemId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ITEMS_KEY, coupleId, planId] });
      invalidateMonthlyBudget(qc, coupleId);
    },
    onError: () => toast.error(t('itemDeleteFailed')),
  });
}

export function useBulkUpdatePlanItems(coupleId: string | null, planId: string | null) {
  const t = useTranslations('cashbook.goals.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      updates,
      revision,
    }: {
      updates: { itemId: string; monthlyAmounts: number[] }[];
      revision?: Omit<AnnualPlanRevision, 'id' | 'createdAt'>;
    }) => {
      await bulkUpdatePlanItems(coupleId!, planId!, updates);
      if (revision) {
        await createPlanRevision(coupleId!, planId!, revision);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ITEMS_KEY, coupleId, planId] });
      qc.invalidateQueries({ queryKey: [REVISIONS_KEY, coupleId, planId] });
      invalidateMonthlyBudget(qc, coupleId);
    },
    onError: () => toast.error(t('bulkFailed')),
  });
}

// ── Derived Data ──

export type AnnualSummary = AnnualPlanTotals & {
  surplus: number;
};

export function useAnnualSummary(items: AnnualPlanItem[] | undefined): AnnualSummary {
  return useMemo(() => {
    if (!items || items.length === 0) {
      return { income: 0, expense: 0, surplus: 0 };
    }
    const totals = totalsFromItems(items);
    return { ...totals, surplus: totals.income - totals.expense };
  }, [items]);
}

export function useValidateAnnualPlan(items: AnnualPlanItem[] | undefined): AnnualPlanValidation {
  return useMemo(() => {
    if (!items || items.length === 0) {
      return {
        ok: true,
        deficit: 0,
        totals: { income: 0, expense: 0 },
        monthly: [],
        deficitMonths: [],
      };
    }
    return validateAnnualPlan(items);
  }, [items]);
}

export function filterItemsByGroup(
  items: AnnualPlanItem[] | undefined,
  group: CategoryGroup
): AnnualPlanItem[] {
  if (!items) return [];
  return items.filter((item) => item.group === group);
}
