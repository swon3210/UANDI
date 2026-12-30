'use client';

import { useAtomValue } from 'jotai';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@uandi/cashbook-core';
import { userAtom } from '@/stores/auth.store';
import { updateCoupleCurrency, type CoupleSettings } from '@/services/couple';
import { coupleSettingsKey, useCoupleSettings } from './useCoupleSettings';

/** 지금 커플의 가계부 통화. 불러오기 전·커플 없음은 KRW (docs/11-multi-currency.md) */
export function useCurrency(): CurrencyCode {
  const user = useAtomValue(userAtom);
  const { data } = useCoupleSettings(user?.coupleId ?? null);
  return data?.currency ?? DEFAULT_CURRENCY;
}

/** 가계부 통화 변경. 내역이 있으면 부르지 않는다(가계부 설정 화면이 막는다) */
export function useUpdateCoupleCurrency(coupleId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (currency: CurrencyCode) => updateCoupleCurrency(coupleId!, currency),
    onSuccess: (_, currency) => {
      queryClient.setQueryData<CoupleSettings>(
        coupleSettingsKey(coupleId),
        (prev) => prev && { ...prev, currency }
      );
    },
  });
}
