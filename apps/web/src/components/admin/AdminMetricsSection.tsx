'use client';

import { toast } from 'sonner';
import { MascotLoader } from '@/components/MascotLoader';
import { useAdminGa, useAdminMetrics, useMeasureAdminMetrics } from '@/hooks/useAdminMetrics';
import { dayKey, seoulDay } from '@/lib/admin/core-metrics';
import type { AdminGaState } from './AdminGaSection';
import { AdminMetricsPanel } from './AdminMetricsPanel';

/** 「지표」 탭 — 저장된 핵심 지표와 같은 7일의 GA 값을 불러와 연결한다(docs/pages/11-admin-metrics.md). */
export function AdminMetricsSection() {
  const metrics = useAdminMetrics();
  const measure = useMeasureAdminMetrics();
  const gaQuery = useAdminGa(metrics.data?.latest?.alive.to ?? null);

  if (metrics.isLoading) return <MascotLoader />;
  if (!metrics.data)
    return <p className="text-sm text-destructive">{metrics.error?.message ?? ''}</p>;

  let ga: AdminGaState;
  if (gaQuery.isFetching || gaQuery.isPending) ga = { status: 'loading' };
  else if (gaQuery.error) ga = { status: 'error', message: gaQuery.error.message };
  else if (!gaQuery.data?.report) ga = { status: 'not_configured' };
  else ga = { status: 'ready', report: gaQuery.data.report };

  return (
    <AdminMetricsPanel
      {...metrics.data}
      today={dayKey(seoulDay(metrics.dataUpdatedAt))}
      isMeasuring={measure.isPending}
      onMeasure={() => measure.mutate(undefined, { onError: (e) => toast.error(e.message) })}
      ga={ga}
      onRetryGa={() => void gaQuery.refetch()}
    />
  );
}
