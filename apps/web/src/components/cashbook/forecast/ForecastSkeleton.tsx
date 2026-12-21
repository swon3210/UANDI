import { Skeleton } from '@uandi/ui';

/** 현금흐름 로딩 — 결론 카드 · 그래프 · 월별 요약 · 목록 자리. */
export function ForecastSkeleton() {
  return (
    <div className="space-y-4" data-testid="forecast-skeleton">
      <Skeleton className="h-[168px] rounded-xl" />
      <Skeleton className="h-[184px] rounded-xl" />
      <div className="flex gap-2">
        <Skeleton className="h-[150px] flex-1 rounded-xl" />
        <Skeleton className="h-[150px] flex-1 rounded-xl" />
      </div>
      <Skeleton className="h-[120px] rounded-xl" />
    </div>
  );
}
