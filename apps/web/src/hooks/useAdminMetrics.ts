import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminForbiddenError } from '@/services/admin';
import {
  fetchAdminGa,
  fetchAdminMetrics,
  measureAdminMetrics,
  type AdminMetricsResponse,
} from '@/services/admin-metrics';

// 어드민 지표 — docs/pages/11-admin-metrics.md

/** 「지표」 탭의 조회 전부. 헤더 새로고침이 이 키로 한꺼번에 무효화한다. */
export const ADMIN_METRICS_KEY = ['adminMetrics'];
const SNAPSHOTS_KEY = [...ADMIN_METRICS_KEY, 'snapshots'];

/** 저장된 핵심 지표. 자동 갱신 없이 탭을 열 때만 조회한다. */
export function useAdminMetrics() {
  return useQuery({
    queryKey: SNAPSHOTS_KEY,
    queryFn: fetchAdminMetrics,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: (count, error) => !(error instanceof AdminForbiddenError) && count < 2,
  });
}

/** 지금 재고, 오늘 값을 화면에 바로 반영한다. */
export function useMeasureAdminMetrics() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: measureAdminMetrics,
    onSuccess: ({ latest }) =>
      queryClient.setQueryData<AdminMetricsResponse>(SNAPSHOTS_KEY, (prev) => ({
        latest,
        trend: [
          ...(prev?.trend ?? []).filter((p) => p.date !== latest.date),
          { date: latest.date, alive: latest.alive.all },
        ],
      })),
  });
}

/** to(YYYY-MM-DD)로 끝나는 7일의 GA 값. 실패는 대부분 설정 문제라 다시 시도하지 않는다. */
export function useAdminGa(to: string | null) {
  return useQuery({
    queryKey: [...ADMIN_METRICS_KEY, 'ga', to],
    queryFn: () => fetchAdminGa(to!),
    enabled: !!to,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
}
