'use client';

import dayjs from 'dayjs';
import { ChartLine, RefreshCw, TriangleAlert } from 'lucide-react';
import { Button, EmptyState } from '@uandi/ui';
import type { AdminMetricsResponse } from '@/services/admin-metrics';
import { AdminAliveCard } from './AdminAliveCard';
import { AdminGaSection, type AdminGaState } from './AdminGaSection';
import { AdminMetricIndicators } from './AdminMetricIndicators';
import { AdminRhythmCard } from './AdminRhythmCard';

function Notice({ testId, children }: { testId: string; children: string }) {
  return (
    <p
      data-testid={testId}
      className="flex items-start gap-2 rounded-lg border border-border bg-muted px-3 py-2 text-sm"
    >
      <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

export type AdminMetricsPanelProps = AdminMetricsResponse & {
  /** 오늘(서울, YYYY-MM-DD). 마지막으로 잰 날과 비교한다. */
  today: string;
  isMeasuring: boolean;
  onMeasure: () => void;
  ga: AdminGaState;
  onRetryGa: () => void;
};

/** 어드민 「지표」 탭의 화면(docs/pages/11-admin-metrics.md). */
export function AdminMetricsPanel({
  latest,
  trend,
  today,
  isMeasuring,
  onMeasure,
  ga,
  onRetryGa,
}: AdminMetricsPanelProps) {
  const measureButton = (label: string) => (
    <Button
      variant="outline"
      size="sm"
      data-testid="admin-metrics-measure"
      onClick={onMeasure}
      disabled={isMeasuring}
    >
      <RefreshCw size={14} className={isMeasuring ? 'animate-spin' : undefined} aria-hidden />
      {isMeasuring ? '재는 중' : label}
    </Button>
  );

  if (!latest) {
    return (
      <EmptyState
        icon={<ChartLine />}
        title="아직 잰 값이 없어요"
        description="매일 밤 자동으로 재요. 지금 바로 잴 수도 있어요"
        action={measureButton('지금 재기')}
      />
    );
  }

  const daysSince = dayjs(today).diff(dayjs(latest.date), 'day');
  const { info } = latest;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {dayjs(latest.measuredAt).format('YYYY.MM.DD HH:mm')}에 잰 값 · 가입자{' '}
            {latest.userCount}명 · 가계부 {latest.bookCount.all}개 · 제외한 계정{' '}
            {info.excludedUsers}명
          </p>
          {measureButton('지금 다시 재기')}
        </div>
        {daysSince > 2 ? (
          <Notice testId="admin-metrics-stale">
            {`${daysSince}일째 새 값이 없어요. 매일 밤 도는 자동 측정이 멈췄는지 확인해 주세요.`}
          </Notice>
        ) : null}
        {info.unknownExcluded > 0 ? (
          <Notice testId="admin-metrics-unknown-excluded">
            {`제외할 계정 ${info.unknownExcluded}개를 찾지 못했어요. METRICS_EXCLUDE_EMAILS를 확인해 주세요.`}
          </Notice>
        ) : null}
        <AdminAliveCard alive={latest.alive} trend={trend} />
        <AdminMetricIndicators metrics={latest} />
      </div>
      <AdminGaSection ga={ga} onRetry={onRetryGa} />
      <AdminRhythmCard rhythm={latest.rhythm} />
    </div>
  );
}
