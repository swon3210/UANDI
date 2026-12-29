import type { CoreMetrics, MetricGroups, MetricRatio } from '@/services/admin-metrics';

function formatRatio({ count, of }: MetricRatio): string {
  return of === 0 ? '대상 없음' : `${Math.round((count / of) * 100)}% (${count}/${of})`;
}

type Indicator = {
  key: string;
  name: string;
  question: string;
  definition: string;
  value: MetricRatio;
  groups?: MetricGroups<MetricRatio>;
};

export type AdminMetricIndicatorsProps = {
  metrics: Pick<CoreMetrics, 'activation' | 'retention' | 'connection' | 'coViewing'>;
};

/** 핵심 지표를 움직이는 지표 네 개. 뜻은 docs/12-metrics.md. */
export function AdminMetricIndicators({ metrics }: AdminMetricIndicatorsProps) {
  const items: Indicator[] = [
    {
      key: 'activation',
      name: '활성화',
      question: '첫 내역을 넣기까지 막히지 않나요?',
      definition: '만든 지 7일 안에 직접 적은 가계부',
      value: metrics.activation.all,
      groups: metrics.activation,
    },
    {
      key: 'retention',
      name: '유지',
      question: '한 번 써 보고 떠나지 않나요?',
      definition: '첫 기록 4주 뒤 한 주 안에 직접 적은 가계부',
      value: metrics.retention.all,
      groups: metrics.retention,
    },
    {
      key: 'connection',
      name: '연결',
      question: '함께 쓰는 장점이 전해지나요?',
      definition: '가입자 중 짝꿍과 연결된 사람',
      value: metrics.connection,
    },
    {
      key: 'co-viewing',
      name: '함께 보기',
      question: '짝꿍도 볼 이유를 느끼나요?',
      definition: '살아 있는 커플 가계부 중 7일 안에 둘 다 앱을 연 가계부',
      value: metrics.coViewing,
    },
  ];

  return (
    <section
      data-testid="admin-metrics-indicators"
      aria-label="이 숫자를 움직이는 지표"
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      {items.map((item) => (
        <div
          key={item.key}
          data-testid={`admin-metric-${item.key}`}
          className="rounded-xl border border-border bg-card p-4"
        >
          <h3 className="text-sm font-semibold">{item.name}</h3>
          <p className="text-xs text-muted-foreground">{item.question}</p>
          {item.value.of === 0 ? (
            <p className="mt-3 text-lg font-semibold text-muted-foreground">대상 없음</p>
          ) : (
            <p className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold">
                {Math.round((item.value.count / item.value.of) * 100)}%
              </span>
              <span className="text-sm text-muted-foreground">
                ({item.value.count}/{item.value.of})
              </span>
            </p>
          )}
          <p className="mt-2 break-keep text-xs text-muted-foreground">{item.definition}</p>
          {item.groups ? (
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 text-xs">
              <dt className="text-muted-foreground">커플</dt>
              <dd>{formatRatio(item.groups.couple)}</dd>
              <dt className="text-muted-foreground">혼자</dt>
              <dd>{formatRatio(item.groups.solo)}</dd>
            </dl>
          ) : null}
        </div>
      ))}
    </section>
  );
}
