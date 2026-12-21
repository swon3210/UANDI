'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { Area, AreaChart, ReferenceDot, ReferenceLine, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@uandi/ui';
import { formatAmount, formatCurrency } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import type { ForecastDay, ForecastMode } from '@/utils/forecast';

type ForecastChartProps = {
  days: ForecastDay[];
  mode: ForecastMode;
  lowest: { date: Date; balance: number };
  /** 그래프 전체를 설명하는 문장(결론 문장). 스크린리더용 */
  ariaLabel: string;
};

type Point = { key: string; balance: number; day: ForecastDay };

const TOOLTIP_ITEMS = 3;
const PRIMARY = 'hsl(var(--primary))';
const DESTRUCTIVE = 'hsl(var(--destructive))';

function ForecastTooltip({
  active,
  payload,
  mode,
}: {
  active?: boolean;
  payload?: { payload: Point }[];
  mode: ForecastMode;
}) {
  const t = useTranslations('cashbook.forecast.chart');
  if (!active || !payload?.length) return null;
  const { day } = payload[0].payload;
  const shown = day.items.slice(0, TOOLTIP_ITEMS);
  const rest = day.items.length - shown.length;
  return (
    <div className="min-w-[160px] rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-foreground">
        {dayjs(day.date).format(dateFormat('monthDayWeekday'))}
      </p>
      <p className="mt-1 flex justify-between gap-3 text-muted-foreground">
        <span>{mode === 'balance' ? t('balance') : t('delta')}</span>
        <span className="font-semibold tabular-nums text-foreground">
          {formatCurrency(day.balance)}
        </span>
      </p>
      {shown.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 border-t border-border/60 pt-1.5">
          {shown.map((it) => (
            <li key={it.id} className="flex justify-between gap-3">
              <span className="truncate text-muted-foreground">{it.label}</span>
              <span
                className={
                  it.type === 'income' ? 'tabular-nums text-income' : 'tabular-nums text-expense'
                }
              >
                {formatAmount(it.amount, it.type)}
              </span>
            </li>
          ))}
          {rest > 0 && <li className="text-muted-foreground">{t('more', { count: rest })}</li>}
        </ul>
      )}
      {day.variable > 0 && (
        <p className="mt-1 flex justify-between gap-3 text-muted-foreground">
          <span>{t('variable')}</span>
          <span className="tabular-nums">{formatAmount(day.variable, 'expense')}</span>
        </p>
      )}
    </div>
  );
}

/**
 * 오늘 ~ 기간 끝 일별 잔액 계단 그래프. 최저점에 점, 0 아래로 내려가면 기준선과 경고 색.
 * 명세: docs/pages/inner/cashbook-forecast.md 「그래프」
 */
export function ForecastChart({ days, mode, lowest, ariaLabel }: ForecastChartProps) {
  const t = useTranslations('cashbook.forecast.chart');
  const data = useMemo<Point[]>(
    () => days.map((day) => ({ key: day.key, balance: day.balance, day })),
    [days]
  );
  const monthTicks = useMemo(
    () => days.filter((d) => d.date.getDate() === 1).map((d) => d.key),
    [days]
  );
  const goesNegative = days.some((d) => d.balance < 0);
  const color = goesNegative ? DESTRUCTIVE : PRIMARY;
  const lowestKey = dayjs(lowest.date).format('YYYY-MM-DD');
  const chartConfig = useMemo(
    () =>
      ({
        balance: { label: mode === 'balance' ? t('balance') : t('delta'), color },
      }) satisfies ChartConfig,
    [mode, t, color]
  );

  return (
    <section
      className="rounded-xl border border-border bg-card px-2 pb-2 pt-4"
      data-testid="forecast-chart"
      role="img"
      aria-label={ariaLabel}
    >
      <ChartContainer config={chartConfig} className="h-[160px] w-full">
        <AreaChart data={data} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="forecast-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="key"
            ticks={monthTicks}
            tickLine={false}
            axisLine={false}
            tickMargin={6}
            tickFormatter={(key: string) => dayjs(key).format(dateFormat('monthShort'))}
            interval={0}
            fontSize={11}
          />
          <YAxis hide domain={['dataMin', 'dataMax']} />
          {goesNegative && (
            <ReferenceLine y={0} stroke={DESTRUCTIVE} strokeDasharray="4 4" strokeOpacity={0.6} />
          )}
          <ChartTooltip cursor={false} content={<ForecastTooltip mode={mode} />} />
          <Area
            dataKey="balance"
            type="stepAfter"
            stroke={color}
            strokeWidth={2}
            fill="url(#forecast-fill)"
            isAnimationActive={false}
            dot={false}
            activeDot={{ r: 4 }}
          />
          <ReferenceDot
            x={lowestKey}
            y={lowest.balance}
            r={4}
            fill={color}
            stroke="hsl(var(--card))"
            strokeWidth={2}
            ifOverflow="extendDomain"
            aria-label={t('lowestMark')}
          />
        </AreaChart>
      </ChartContainer>
    </section>
  );
}
