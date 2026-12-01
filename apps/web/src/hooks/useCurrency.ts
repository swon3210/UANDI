'use client';

import { useAtomValue } from 'jotai';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@uandi/cashbook-core';
import { userAtom } from '@/stores/auth.store';
import { getCoupleCurrency, updateCoupleCurrency } from '@/services/couple';

const coupleCurrencyKey = (coupleId: string | null) => ['coupleCurrency', coupleId] as const;

/** 커플 가계부 통화 쿼리. 통화는 거의 바뀌지 않아 다시 읽지 않는다(바꾸면 mutation 이 캐시를 갱신) */
export function useCoupleCurrency(coupleId: string | null) {
  return useQuery({
    queryKey: coupleCurrencyKey(coupleId),
    queryFn: () => getCoupleCurrency(coupleId!),
    enabled: !!coupleId,
    staleTime: Infinity,
  });
}

/** 지금 커플의 가계부 통화. 불러오기 전·커플 없음은 KRW (docs/11-multi-currency.md) */
export function useCurrency(): CurrencyCode {
  const user = useAtomValue(userAtom);
  const { data } = useCoupleCurrency(user?.coupleId ?? null);
  return data ?? DEFAULT_CURRENCY;
}

/** 가계부 통화 변경. 내역이 있으면 부르지 않는다(가계부 설정 화면이 막는다) */
export function useUpdateCoupleCurrency(coupleId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (currency: CurrencyCode) => updateCoupleCurrency(coupleId!, currency),
    onSuccess: (_, currency) => {
      queryClient.setQueryData(coupleCurrencyKey(coupleId), currency);
    },
  });
}
