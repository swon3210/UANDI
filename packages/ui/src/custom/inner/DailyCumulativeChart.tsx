'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '../../components/chart';
import { formatChartMoneyCompact, formatChartMoney } from '../../lib/money-format';
import type { CurrencyCode } from '@uandi/cashbook-core/utils/money';

export type DailyCumulativePoint = {
  day: number; // 1~31
  cumulative: number | null; // 누적 실제 지출 (오늘 이후 날짜는 null → 라인이 오늘에서 멈춤)
};

export type DailyCumulativeChartProps = {
  data: DailyCumulativePoint[];
  /** 이번 달 지출 예산 = 가로 "천장"선. 0 이하이면 천장선을 그리지 않는다. */
  budgetCeiling: number;
  /** 커플 가계부 통화. 금액은 이 통화의 최소 단위 정수 (기본 KRW) */
  currency?: CurrencyCode;
  className?: string;
};

// 색은 hex 리터럴로 고정 — PNG/PDF 캡처 시 색 누락 방지
const CUMULATIVE_COLOR = '#e8837a';

export function DailyCumulativeChart({
  data,
  budgetCeiling,
  currency,
  className,
}: DailyCumulativeChartProps) {
  const t = useTranslations('ui.charts');
  const locale = useLocale();
  const hasCeiling = budgetCeiling > 0;
  const chartConfig = useMemo(
    () =>
      ({
        cumulative: { label: t('cumulative'), color: CUMULATIVE_COLOR },
      }) satisfies ChartConfig,
    [t]
  );
  const compact = (n: number) => formatChartMoneyCompact(n, locale, currency);

  return (
    <ChartContainer
      config={chartConfig}
      data-testid="daily-cumulative-chart"
      className={className ?? 'aspect-[16/10] w-full'}
    >
      <AreaChart data={data} margin={{ left: 8, right: 8, top: 12, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="day"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tickFormatter={(d) => t('dayTick', { day: d })}
          interval="preserveStartEnd"
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tickMargin={4}
          width={48}
          tickFormatter={compact}
          domain={[0, (dataMax: number) => Math.max(budgetCeiling, dataMax) * 1.05]}
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              labelFormatter={(label) => t('dayLabel', { day: String(label) })}
              formatter={(value) => (
                <span className="font-mono tabular-nums">
                  {t('cumulativeValue', {
                    amount:
                      typeof value === 'number'
                        ? formatChartMoney(value, locale, currency)
                        : String(value),
                  })}
                </span>
              )}
            />
          }
        />
        {hasCeiling && (
          <ReferenceLine
            y={budgetCeiling}
            stroke="#94a3b8"
            strokeDasharray="6 4"
            strokeWidth={1.5}
            label={{
              value: t('budgetLine', { amount: compact(budgetCeiling) }),
              position: 'insideTopRight',
              fill: '#64748b',
              fontSize: 11,
            }}
          />
        )}
        <Area
          type="monotone"
          dataKey="cumulative"
          stroke={CUMULATIVE_COLOR}
          fill={CUMULATIVE_COLOR}
          fillOpacity={0.2}
          strokeWidth={2}
          dot={false}
          connectNulls={false}
        />
      </AreaChart>
    </ChartContainer>
  );
}
