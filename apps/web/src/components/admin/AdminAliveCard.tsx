'use client';

import dayjs from 'dayjs';
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@uandi/ui';
import type { AliveTrendPoint, CoreMetrics } from '@/services/admin-metrics';

const chartConfig = {
  alive: { label: '살아 있는 가계부', color: 'hsl(var(--primary))' },
} satisfies ChartConfig;

function describeChange(diff: number): string {
  if (diff === 0) return '7일 전과 같아요';
  return `7일 전보다 ${Math.abs(diff)}개 ${diff > 0 ? '늘었어요' : '줄었어요'}`;
}

const shortDate = (ms: number) => dayjs(ms).format('M/D');

export type AdminAliveCardProps = {
  alive: CoreMetrics['alive'];
  /** 저장된 값(날짜 오름차순). 마지막이 지금 보여주는 값이다. */
  trend: AliveTrendPoint[];
};

/** 핵심 지표 — 살아 있는 가계부 수와 추이(docs/pages/11-admin-metrics.md). */
export function AdminAliveCard({ alive, trend }: AdminAliveCardProps) {
  const weekAgo = dayjs(alive.to).subtract(7, 'day').format('YYYY-MM-DD');
  const before = trend.find((p) => p.date === weekAgo);
  // 못 잰 날이 있어도 간격이 맞게 그리도록 시각을 축으로 쓴다
  const points = trend.map((p) => ({ time: dayjs(p.date).valueOf(), alive: p.alive }));

  return (
    <section
      data-testid="admin-metrics-alive"
      className="grid gap-6 rounded-xl border border-border bg-card p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
    >
      <div>
        <h2 className="text-sm font-semibold">살아 있는 가계부</h2>
        <p className="mt-2 flex items-baseline gap-1">
          <span data-testid="admin-metrics-alive-all" className="text-5xl font-semibold">
            {alive.all}
          </span>
          <span className="text-sm text-muted-foreground">개</span>
        </p>
        <p className="mt-2 text-sm">
          커플 {alive.couple} · 혼자 {alive.solo}
        </p>
        {before ? <p className="mt-1 text-sm">{describeChange(alive.all - before.alive)}</p> : null}
        <p className="mt-3 break-keep text-xs text-muted-foreground">
          {dayjs(alive.from).format('M월 D일')}~{dayjs(alive.to).format('M월 D일')}에 새 내역이
          쌓였고 누군가 앱을 연 가계부
        </p>
      </div>

      {points.length < 2 ? (
        <p className="flex min-h-32 items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground">
          내일부터 추이가 쌓여요
        </p>
      ) : (
        <ChartContainer
          config={chartConfig}
          data-testid="admin-metrics-trend"
          className="aspect-auto h-44 w-full"
        >
          <LineChart data={points} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="time"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={32}
              tickFormatter={shortDate}
            />
            <YAxis
              width={32}
              allowDecimals={false}
              domain={[0, 'auto']}
              tickLine={false}
              axisLine={false}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) =>
                    shortDate((payload?.[0]?.payload as { time: number }).time)
                  }
                />
              }
            />
            <Line
              dataKey="alive"
              type="linear"
              stroke="var(--color-alive)"
              strokeWidth={2}
              dot={points.length <= 14 ? { r: 4, fill: 'var(--color-alive)' } : false}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartContainer>
      )}
    </section>
  );
}
