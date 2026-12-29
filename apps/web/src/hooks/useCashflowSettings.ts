import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { trackFeature } from '@/lib/analytics';
import { getCashflowSettings, setBalanceAnchor } from '@/services/cashflow-settings';

export const CASHFLOW_SETTINGS_QUERY_KEY = 'cashflowSettings';
const QUERY_KEY = CASHFLOW_SETTINGS_QUERY_KEY;

export function useCashflowSettings(coupleId: string | null) {
  return useQuery({
    queryKey: [QUERY_KEY, coupleId],
    queryFn: () => getCashflowSettings(coupleId!),
    enabled: !!coupleId,
  });
}

/** 실제 잔액 저장 — 기준점 = (오늘, 금액). */
export function useSetBalanceAnchor(coupleId: string | null, uid: string | null) {
  const t = useTranslations('cashbook.forecast.balance');
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (amount: number) => setBalanceAnchor(coupleId!, { amount, updatedBy: uid ?? '' }),
    onSuccess: () => {
      trackFeature('forecast_balance', 'screen');
      qc.invalidateQueries({ queryKey: [QUERY_KEY, coupleId] });
      toast.success(t('saved'));
    },
    onError: () => {
      toast.error(t('saveFailed'));
    },
  });
}
