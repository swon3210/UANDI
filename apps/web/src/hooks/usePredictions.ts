import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { Timestamp } from 'firebase/firestore';
import {
  getPredictionsInRange,
  getActivePredictions,
  addPrediction,
  confirmPrediction,
  rejectPrediction,
  dismissPrompt,
  deletePrediction,
  updatePrediction,
  type ConfirmOverride,
} from '@/services/predictions';
import type { CashbookPrediction } from '@/types';

export const PREDICTIONS_QUERY_KEY = 'cashbookPredictions';
const QUERY_KEY = PREDICTIONS_QUERY_KEY;
// useCashbook.ts의 QUERY_KEY와 동일해야 한다(✓ 확정이 cashbookEntries 캐시에 영향).
const CASHBOOK_ENTRIES_KEY = 'cashbookEntries';

/**
 * 자동감지(source: 'auto') 예측은 제거됐다(단일 출처 = 카테고리 정기 발생).
 * 기존에 생성된 auto doc은 삭제하지 않고 조회 단계에서 비활성화한다 — 화면·잔액·dedup(G2)에서 일괄 제외.
 * (남는 예측은 사용자가 캘린더에서 직접 만든 'calendar' 출처뿐.)
 */
function excludeAutoPredictions(predictions: CashbookPrediction[]): CashbookPrediction[] {
  return predictions.filter((p) => p.source !== 'auto');
}

export function usePredictionsInRange(coupleId: string | null, start: Date, end: Date) {
  return useQuery({
    queryKey: [QUERY_KEY, coupleId, 'range', start.toISOString(), end.toISOString()],
    queryFn: () => getPredictionsInRange(coupleId!, start, end),
    enabled: !!coupleId,
    select: excludeAutoPredictions,
  });
}

export function useActivePredictions(coupleId: string | null, from: Date) {
  return useQuery({
    queryKey: [QUERY_KEY, coupleId, 'active', from.toISOString()],
    queryFn: () => getActivePredictions(coupleId!, from),
    enabled: !!coupleId,
    select: excludeAutoPredictions,
  });
}

export function useAddPrediction(coupleId: string | null) {
  const t = useTranslations('cashbook.prediction.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<CashbookPrediction, 'id' | 'coupleId' | 'createdAt' | 'updatedAt'>) =>
      addPrediction(coupleId!, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] }),
    onError: () => toast.error(t('addFailed')),
  });
}

export function useConfirmPrediction(coupleId: string | null) {
  const t = useTranslations('cashbook.prediction.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      prediction,
      override,
    }: {
      prediction: CashbookPrediction;
      override?: ConfirmOverride;
    }) => confirmPrediction(coupleId!, prediction, override),
    onSuccess: () => {
      // ✓ 확정은 예측 doc과 실거래를 동시에 바꾸므로 양쪽 캐시를 모두 무효화한다.
      qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] });
      qc.invalidateQueries({ queryKey: [CASHBOOK_ENTRIES_KEY, coupleId] });
    },
    onError: () => toast.error(t('confirmFailed')),
  });
}

export function useRejectPrediction(coupleId: string | null) {
  const t = useTranslations('cashbook.prediction.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (predictionId: string) => rejectPrediction(coupleId!, predictionId),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] }),
    onError: () => toast.error(t('rejectFailed')),
  });
}

/** ✗ 가계부 프롬프트만 닫기(calendar 출처). 캘린더 예측은 유지. */
export function useDismissPrompt(coupleId: string | null) {
  const t = useTranslations('cashbook.prediction.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (predictionId: string) => dismissPrompt(coupleId!, predictionId),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] }),
    onError: () => toast.error(t('failed')),
  });
}

export function useDeletePrediction(coupleId: string | null) {
  const t = useTranslations('cashbook.prediction.toasts');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (predictionId: string) => deletePrediction(coupleId!, predictionId),
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] }),
    onError: () => toast.error(t('deleteFailed')),
  });
}

// ── 현금흐름 계획(source: 'calendar') — docs/pages/inner/cashbook-forecast.md 「계획」 ──

export type PlanInput = {
  type: CashbookPrediction['type'];
  name: string;
  amount: number;
  date: Date;
  category: string;
};

/** 계획 추가·수정·삭제. 성공하면 예측 캐시(현금흐름·내역 예정 점)를 함께 무효화한다. */
export function usePlanMutations(coupleId: string | null, uid: string | null) {
  const t = useTranslations('cashbook.forecast.plan');
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] });

  const add = useMutation({
    mutationFn: (plan: PlanInput) =>
      addPrediction(coupleId!, {
        createdBy: uid ?? '',
        source: 'calendar',
        status: 'predicted',
        type: plan.type,
        amount: plan.amount,
        category: plan.category,
        description: plan.name,
        date: Timestamp.fromDate(plan.date),
        recurrenceKey: null,
        confidence: 1,
        rejectedUntil: null,
        linkedEntryId: null,
        promptDismissed: false,
      }),
    onSuccess: () => {
      invalidate();
      toast.success(t('saved'));
    },
    onError: () => toast.error(t('saveFailed')),
  });

  const update = useMutation({
    mutationFn: ({ id, plan }: { id: string; plan: PlanInput }) =>
      updatePrediction(coupleId!, id, {
        type: plan.type,
        amount: plan.amount,
        category: plan.category,
        description: plan.name,
        date: Timestamp.fromDate(plan.date),
      }),
    onSuccess: () => {
      invalidate();
      toast.success(t('saved'));
    },
    onError: () => toast.error(t('saveFailed')),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deletePrediction(coupleId!, id),
    onSuccess: () => {
      invalidate();
      toast.success(t('deleted'));
    },
    onError: () => toast.error(t('saveFailed')),
  });

  return { add, update, remove };
}
