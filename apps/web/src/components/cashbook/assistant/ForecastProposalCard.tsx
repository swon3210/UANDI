'use client';

import { useMemo, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { ArrowRight, CalendarClock, Wallet } from 'lucide-react';
import { Line, LineChart, ReferenceLine, YAxis } from 'recharts';
import { Button, ChartContainer, cn, type ChartConfig } from '@uandi/ui';
import { CategoryIcon } from '@/components/cashbook/CategoryIcon';
import { formatAmount, formatCurrency } from '@/utils/currency';
import { dateFormat } from '@/utils/date';
import { ActionCard } from './ActionCard';
import type {
  ForecastProposalMode,
  ForecastProposalPlan,
  ForecastSnapshot,
  ProposalStatus,
} from './assistant-types';

type ForecastProposalCardProps = {
  mode: ForecastProposalMode;
  plan?: ForecastProposalPlan;
  previousPlan?: ForecastProposalPlan;
  balance?: { amount: number; previous: number | null };
  before: ForecastSnapshot;
  after: ForecastSnapshot;
  outOfRange?: boolean;
  status: ProposalStatus;
  onConfirm: () => void;
  onCancel: () => void;
  /** 끝난 카드의 [현금흐름 보기] */
  onOpen: () => void;
};

const PRIMARY = 'hsl(var(--primary))';
const MUTED = 'hsl(var(--muted-foreground))';
const DESTRUCTIVE = 'hsl(var(--destructive))';

const day = (date: string) => dayjs(date).format(dateFormat('monthDay'));

/** 잔액 모드는 그대로(음수면 -), 순변화 모드는 부호를 붙인다 */
function amountOf(snapshot: ForecastSnapshot, value: number): string {
  if (snapshot.mode === 'balance') return formatCurrency(value);
  if (value === 0) return formatCurrency(0);
  return `${value > 0 ? '+' : '-'}${formatCurrency(Math.abs(value))}`;
}

/** 전 → 후. 같으면 후 값만 */
function Change({
  before,
  after,
  unchangedLabel,
  emphasize = true,
}: {
  before: ReactNode | null;
  after: ReactNode;
  unchangedLabel?: string;
  emphasize?: boolean;
}) {
  if (before === null) {
    return <span className="font-semibold text-foreground">{after}</span>;
  }
  return (
    <span className="flex min-w-0 flex-wrap items-center justify-end gap-x-1 gap-y-0.5">
      <span className="text-muted-foreground">{before}</span>
      <ArrowRight size={12} className="shrink-0 text-muted-foreground" aria-hidden />
      <span className={cn(emphasize && 'font-semibold text-foreground')}>
        {unchangedLabel ?? after}
      </span>
    </span>
  );
}

function SummaryRow({
  label,
  testId,
  children,
}: {
  label: string;
  testId: string;
  children: ReactNode;
}) {
  return (
    <div
      className="flex items-start justify-between gap-3 text-xs tabular-nums"
      data-testid={testId}
    >
      <span className="shrink-0 text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

/** 계획 한 줄. 바꾸기면 바뀌는 값만 "전 → 후"로 */
function PlanRow({
  plan,
  previous,
  removing,
}: {
  plan: ForecastProposalPlan;
  previous?: ForecastProposalPlan;
  removing: boolean;
}) {
  const nameChanged = previous && previous.name !== plan.name;
  const dateChanged = previous && previous.date !== plan.date;
  const amountChanged =
    previous && (previous.amount !== plan.amount || previous.type !== plan.type);
  return (
    <div
      className="flex items-center gap-3 rounded-lg bg-secondary/60 px-3 py-2"
      data-testid="forecast-proposal-plan"
    >
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card"
      >
        {plan.icon ? (
          <CategoryIcon name={plan.icon} size={18} color={plan.color} />
        ) : (
          <CalendarClock size={18} className="text-muted-foreground" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'truncate text-sm font-medium text-foreground',
            removing && 'text-muted-foreground line-through'
          )}
        >
          {nameChanged ? `${previous!.name} → ${plan.name}` : plan.name}
        </p>
        <p className="text-xs text-muted-foreground">
          {dateChanged ? `${day(previous!.date)} → ${day(plan.date)}` : day(plan.date)}
          {' · '}
          {plan.category}
        </p>
      </div>
      <div
        className={cn(
          'shrink-0 text-right text-sm font-semibold tabular-nums',
          plan.type === 'income' ? 'text-income' : 'text-expense',
          removing && 'text-muted-foreground line-through'
        )}
      >
        {amountChanged ? (
          <>
            <span className="block text-xs font-normal text-muted-foreground line-through">
              {formatAmount(previous!.amount, previous!.type)}
            </span>
            {formatAmount(plan.amount, plan.type)}
          </>
        ) : (
          formatAmount(plan.amount, plan.type)
        )}
      </div>
    </div>
  );
}

function BalanceRow({ amount, previous }: { amount: number; previous: number | null }) {
  const t = useTranslations('cashbook.assistant.forecast');
  return (
    <div
      className="flex items-center gap-3 rounded-lg bg-secondary/60 px-3 py-2"
      data-testid="forecast-proposal-plan"
    >
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
      >
        <Wallet size={18} />
      </span>
      <p className="min-w-0 flex-1 text-sm font-medium text-foreground">{t('balanceLabel')}</p>
      <div className="shrink-0 text-right text-sm tabular-nums">
        {previous === null ? (
          <>
            <span className="block text-xs text-muted-foreground">{t('balanceFirst')}</span>
            <span className="font-semibold text-foreground">{formatCurrency(amount)}</span>
          </>
        ) : (
          <Change before={formatCurrency(previous)} after={formatCurrency(amount)} />
        )}
      </div>
    </div>
  );
}

/** 반영 전(점선)·후(실선) 일별 잔액. 단위가 다르면(순변화 → 잔액) 후만 그린다 */
function MiniChart({
  before,
  after,
  showBefore,
}: {
  before: ForecastSnapshot;
  after: ForecastSnapshot;
  showBefore: boolean;
}) {
  const t = useTranslations('cashbook.assistant.forecast');
  const data = useMemo(
    () =>
      after.series.map((value, i) => ({
        i,
        after: value,
        ...(showBefore ? { before: before.series[i] ?? null } : {}),
      })),
    [after.series, before.series, showBefore]
  );
  const goesNegative = after.mode === 'balance' && after.series.some((v) => v < 0);
  const color = goesNegative ? DESTRUCTIVE : PRIMARY;
  const config = useMemo(
    () =>
      ({
        after: { label: t('legendAfter'), color },
        before: { label: t('legendBefore'), color: MUTED },
      }) satisfies ChartConfig,
    [t, color]
  );

  return (
    <div data-testid="forecast-proposal-chart" role="img" aria-label={t('chartAria')}>
      <ChartContainer config={config} className="aspect-auto h-20 w-full">
        <LineChart data={data} margin={{ left: 4, right: 4, top: 6, bottom: 6 }}>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          {goesNegative && (
            <ReferenceLine y={0} stroke={DESTRUCTIVE} strokeDasharray="3 3" strokeOpacity={0.5} />
          )}
          {showBefore && (
            <Line
              dataKey="before"
              type="stepAfter"
              stroke={MUTED}
              strokeWidth={1.5}
              strokeDasharray="4 3"
              dot={false}
              isAnimationActive={false}
            />
          )}
          <Line
            dataKey="after"
            type="stepAfter"
            stroke={color}
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ChartContainer>
      {showBefore && (
        <div className="mt-1 flex justify-end gap-3 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <span aria-hidden className="w-3 border-t border-dashed border-muted-foreground" />
            {t('legendBefore')}
          </span>
          <span className="flex items-center gap-1">
            <span aria-hidden className="w-3 border-t-2" style={{ borderColor: color }} />
            {t('legendAfter')}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * 말랑이가 앞으로의 돈(계획·잔액)을 바꾸기 전에 반영 전/후를 보여 주고 확인받는 카드.
 * 명세: docs/pages/inner/cashbook-forecast.md 「확인 카드」
 */
export function ForecastProposalCard({
  mode,
  plan,
  previousPlan,
  balance,
  before,
  after,
  outOfRange = false,
  status,
  onConfirm,
  onCancel,
  onOpen,
}: ForecastProposalCardProps) {
  const t = useTranslations('cashbook.assistant.forecast');
  const done = status === 'done';
  // 단위가 같고(둘 다 잔액이거나 둘 다 순변화) 아직 저장 전일 때만 전/후를 나란히 보여 준다
  const comparable = before.mode === after.mode && !done;

  const endSame = comparable && before.end.balance === after.end.balance;
  const lowestSame =
    comparable &&
    before.lowest.balance === after.lowest.balance &&
    before.lowest.date === after.lowest.date;

  const endLabel =
    after.mode === 'balance'
      ? t('endLabel', { date: day(after.end.date) })
      : t('endDeltaLabel', { date: day(after.end.date) });

  return (
    <ActionCard
      testId="forecast-proposal-card"
      dataMode={mode}
      status={status}
      title={t(`title.${mode}`)}
      doneTitle={t(`done.${mode}`)}
      confirmLabel={t(`confirm.${mode}`)}
      confirmVariant={mode === 'removePlan' ? 'destructive' : 'default'}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <div className="flex flex-col gap-3">
        {plan && <PlanRow plan={plan} previous={previousPlan} removing={mode === 'removePlan'} />}
        {balance && <BalanceRow amount={balance.amount} previous={balance.previous} />}

        <MiniChart before={before} after={after} showBefore={comparable && !endSame} />

        <div className="flex flex-col gap-1.5">
          <SummaryRow label={endLabel} testId="forecast-proposal-end">
            <Change
              before={comparable ? amountOf(before, before.end.balance) : null}
              after={amountOf(after, after.end.balance)}
              unchangedLabel={endSame ? t('unchanged') : undefined}
              emphasize={!endSame}
            />
          </SummaryRow>
          {after.mode === 'balance' && (
            <SummaryRow label={t('lowestLabel')} testId="forecast-proposal-lowest">
              <Change
                before={
                  comparable
                    ? `${day(before.lowest.date)} ${amountOf(before, before.lowest.balance)}`
                    : null
                }
                after={
                  <span className={cn(after.lowest.balance < 0 && 'text-destructive')}>
                    {day(after.lowest.date)} {amountOf(after, after.lowest.balance)}
                  </span>
                }
                unchangedLabel={lowestSame ? t('unchanged') : undefined}
                emphasize={!lowestSame}
              />
            </SummaryRow>
          )}
        </div>

        {outOfRange && (
          <p className="text-xs text-muted-foreground" data-testid="forecast-proposal-out-of-range">
            {t('outOfRange')}
          </p>
        )}

        {done && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            onClick={onOpen}
            data-testid="forecast-proposal-open"
          >
            {t('open')}
          </Button>
        )}
      </div>
    </ActionCard>
  );
}
