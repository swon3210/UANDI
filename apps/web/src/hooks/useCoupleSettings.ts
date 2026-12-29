'use client';

import { useQuery } from '@tanstack/react-query';
import { getCoupleSettings } from '@/services/couple';

export const coupleSettingsKey = (coupleId: string | null) => ['coupleSettings', coupleId] as const;

/**
 * 커플 문서에 있는 가계부 설정(통화·한 달 시작일). 거의 바뀌지 않아 다시 읽지 않는다
 * (바꾸면 mutation 이 캐시를 갱신). 짝꿍이 바꾼 값은 앱을 다시 열 때 반영된다.
 */
export function useCoupleSettings(coupleId: string | null) {
  return useQuery({
    queryKey: coupleSettingsKey(coupleId),
    queryFn: () => getCoupleSettings(coupleId!),
    enabled: !!coupleId,
    staleTime: Infinity,
  });
}
