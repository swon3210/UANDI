'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '../../components/chart';
import { cn } from '../../lib/utils';
import { formatChartMoneyCompact, formatChartMoney } from '../../lib/money-format';
import type { CurrencyCode } from '@uandi/cashbook-core/utils/money';

export type BudgetVsActualPoint = {
  category: string;
  budget: number;
  actual: number;
};

export type BudgetVsActualChartProps = {
  data: BudgetVsActualPoint[];
  /** 커플 가계부 통화. 금액은 이 통화의 최소 단위 정수 (기본 KRW) */
  currency?: CurrencyCode;
  className?: string;
};

// 색은 CSS 변수 대신 hex 리터럴로 고정 — PNG/PDF 캡처 시 색 누락 방지
const BUDGET_COLOR = '#94a3b8';
const ACTUAL_COLOR = '#e8837a';

// 카테고리당 최소 폭(px) — 좁은 화면에서 라벨이 겹치면 가로 스크롤되도록 보장
const MIN_CATEGORY_WIDTH = 64;

export function BudgetVsActualChart({ data, currency, className }: BudgetVsActualChartProps) {
  const t = useTranslations('ui.charts');
  const locale = useLocale();
  const chartConfig = useMemo(
    () =>
      ({
        budget: { label: t('budget'), color: BUDGET_COLOR },
        actual: { label: t('actual'), color: ACTUAL_COLOR },
      }) satisfies ChartConfig,
    [t]
  );

  return (
    <div className={cn('w-full', className)}>
      {/* 범례는 스크롤 영역 밖에 고정 — 가로 스크롤 시에도 항상 보이도록 */}
      <div className="mb-2 flex items-center justify-center gap-4 text-xs text-muted-foreground">
        {Object.values(chartConfig).map((item) => (
          <span key={item.label} className="flex items-center gap-1.5">
            <span
              className="h-2 w-2 shrink-0 rounded-[2px]"
              style={{ backgroundColor: item.color }}
            />
            {item.label}
          </span>
        ))}
      </div>
      <div className="w-full overflow-x-auto">
        <ChartContainer
          config={chartConfig}
          data-testid="budget-vs-actual-chart"
          className="h-56 w-full"
          style={{ minWidth: data.length * MIN_CATEGORY_WIDTH }}
        >
          <BarChart data={data} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="category"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              interval={0}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={4}
              width={48}
              tickFormatter={(n: number) => formatChartMoneyCompact(n, locale, currency)}
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  formatter={(value, name) => (
                    <span className="font-mono tabular-nums">
                      {chartConfig[name as keyof typeof chartConfig]?.label ?? String(name)}{' '}
                      {typeof value === 'number'
                        ? formatChartMoney(value, locale, currency)
                        : value}
                    </span>
                  )}
                />
              }
            />
            <Bar dataKey="budget" fill={BUDGET_COLOR} radius={[4, 4, 0, 0]} />
            <Bar dataKey="actual" fill={ACTUAL_COLOR} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </div>
    </div>
  );
}
