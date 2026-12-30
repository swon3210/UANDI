'use client';

import { createContext, useContext, useEffect } from 'react';
import { useAtomValue } from 'jotai';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { parseMonthStart, type MonthRule, type MonthStart } from '@uandi/cashbook-core';
import { forgetHistoryState } from '@/lib/cashbook-tab-memory';
import { DEFAULT_MONTH_RULE } from '@/lib/month-start';
import { updateCoupleMonthStart, type CoupleSettings } from '@/services/couple';
import { userAtom } from '@/stores/auth.store';
import { coupleSettingsKey, useCoupleSettings } from './useCoupleSettings';
import { useSsrSafeLocalStorage } from './useSsrSafeLocalStorage';

/** 이 기기에서 마지막으로 읽은 규칙. 커플 문서를 기다리지 않고 첫 화면을 그리는 데 쓴다 */
type StoredMonthRule = MonthRule & { coupleId: string };

const STORAGE_KEY = 'cashbook.monthRule';

function toMonthRule({ currency, monthStart }: CoupleSettings): MonthRule {
  return { ...monthStart, useKoreanHolidays: currency === 'KRW' };
}

/**
 * 지금 커플의 한 달 시작일 규칙. `MonthStartScope` 만 쓴다.
 * - `rule`: null = 아직 모른다(이 기기에 저장된 값도 없다). 로그인 확인 전에는 마지막으로 쓴 커플의 규칙이다.
 * - `isSettled`: 서버 값으로 확정됐는가.
 */
export function useMonthRule(): { rule: MonthRule | null; isSettled: boolean } {
  const coupleId = useAtomValue(userAtom)?.coupleId ?? null;
  const { data, isError } = useCoupleSettings(coupleId);
  const [stored, setStored] = useSsrSafeLocalStorage<StoredMonthRule | null>(STORAGE_KEY, null);

  // 외부 저장소(localStorage)를 방금 읽은 값에 맞춘다
  useEffect(() => {
    if (coupleId && data) setStored({ ...toMonthRule(data), coupleId });
  }, [coupleId, data, setStored]);

  if (data) return { rule: toMonthRule(data), isSettled: true };
  if (stored && (coupleId === null || stored.coupleId === coupleId)) {
    const rule = {
      ...parseMonthStart(stored),
      useKoreanHolidays: stored.useKoreanHolidays === true,
    };
    return { rule, isSettled: isError };
  }
  return { rule: coupleId === null || isError ? DEFAULT_MONTH_RULE : null, isSettled: isError };
}

export const MonthRuleSettledContext = createContext(false);

/**
 * 규칙이 서버 값으로 확정됐는가. 그 전에는 기기에 저장된 옛 규칙으로 그렸을 수 있어, 화면이 URL을
 * 고쳐 쓰면 안 된다 — 규칙이 바뀌어 다시 그릴 때 딥링크를 처음부터 다시 읽어야 한다.
 * 쿼리를 직접 구독하지 않고 context 로 받는다. 직접 구독하면 화면을 다시 그리기 전에 신호가 먼저 와서
 * 옛 규칙으로 그린 화면이 URL을 지울 수 있다.
 */
export function useIsMonthRuleSettled(): boolean {
  return useContext(MonthRuleSettledContext);
}

export function useUpdateCoupleMonthStart(coupleId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (monthStart: MonthStart) => updateCoupleMonthStart(coupleId!, monthStart),
    onSuccess: (_, monthStart) => {
      // 내역 탭이 기억하는 "이번 달"은 옛 기준의 이름이라 버린다
      forgetHistoryState();
      queryClient.setQueryData<CoupleSettings>(
        coupleSettingsKey(coupleId),
        (prev) => prev && { ...prev, monthStart }
      );
    },
  });
}
