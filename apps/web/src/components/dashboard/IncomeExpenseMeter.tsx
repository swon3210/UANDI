'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronRight } from 'lucide-react';
import { cn } from '@uandi/ui';
import { formatAmount, formatCurrency } from '@/utils/currency';

type Props = {
  /** 기간 수입 합계 */
  income: number;
  /** 기간 지출 합계 (저축·투자 제외) */
  expense: number;
  /** 모은 돈(저축·투자) 합계. 0이면 막대 조각도 줄도 그리지 않는다. docs/pages/inner/cashbook-saving.md */
  saving?: number;
  /** 모은 돈 줄을 눌렀을 때 열 내역 화면(보고 있는 기간의 저축·투자 내역만) */
  savingHref?: string;
  /**
   * 아직 들어오지 않은 고정 수입 합계(이번 달 예정분). 0보다 크면 수입 금액 옆에 "예정 +N"을 덧붙인다.
   * 비율·남은 금액 계산에는 넣지 않는다 — 실제 내역만으로 계산한다.
   */
  upcomingIncome?: number;
};

/**
 * 지출이 수입의 이 배수를 넘으면 비율이 더는 정보가 아니다(예: 수입 22,000원에 지출 480,086원 = 2182%).
 * 월급 전에 이자·캐시백 같은 소액 수입만 잡힌 달이 대부분이라 수입 0원과 같은 요약으로 접는다.
 * 정확히 이 배수(500%)까지는 게이지를 유지한다.
 */
const MAX_METER_RATIO = 5;

/**
 * 전체 탭: 수입(트랙 = 100%) 중 얼마를 지출로 채웠는지, 넘기지는 않았는지 보여주는 게이지.
 * 수입을 넘기면 막대를 가득 채우고 초과 금액을 알린다.
 * 수입 없이 지출만 있으면 비율을 낼 수 없으니 게이지를 접고 지출 합계만 크게 보여준다.
 * 가득 찬 빨간 막대는 수입 초과 경고와 똑같이 보였고, 비율 자리의 `—`는 오류처럼 읽혔다(2026-12).
 * 월급날 전에는 수입이 없는 게 당연해서 "아직 수입을 안 적었어요" 같은 재촉 문구도 두지 않는다
 * (2026-11 걷기). 수입은 "수입 0원" 한 줄로 충분하다.
 * 모은 돈은 지출과 다른 색으로 이어 칠하고, 비율·접기 판단에는 넣지 않는다. 남은 금액에서는 뺀다.
 * 수입이 있어도 지출이 그 5배를 넘으면(`MAX_METER_RATIO`) 같은 요약으로 접는다(2026-12).
 */
export function IncomeExpenseMeter({
  income,
  expense,
  saving = 0,
  savingHref,
  upcomingIncome = 0,
}: Props) {
  const t = useTranslations('dashboard.meter');
  const tTotal = useTranslations('dashboard.total');
  const hasIncome = income > 0;
  const ratio = hasIncome ? expense / income : 0;
  const isOver = ratio > 1;
  const percent = hasIncome ? Math.round(ratio * 100) : null;
  const fillWidth = `${Math.min(ratio, 1) * 100}%`;

  // 막대는 지출 → 모은 돈 순으로 채우고, 합이 수입을 넘으면 남은 자리까지만 칠한다
  const savingRatio = hasIncome ? saving / income : 0;
  const savingWidth = `${Math.min(savingRatio, Math.max(1 - ratio, 0)) * 100}%`;
  const left = income - expense - saving;

  const isRatioMeaningless = hasIncome ? ratio > MAX_METER_RATIO : expense > 0 || saving > 0;
  const upcomingLabel =
    upcomingIncome > 0 ? t('upcoming', { amount: formatAmount(upcomingIncome, 'income') }) : null;

  const savingLine =
    saving > 0 ? (
      <SavingLine
        amount={saving}
        percent={
          hasIncome && !isRatioMeaningless && savingRatio <= MAX_METER_RATIO
            ? Math.round(savingRatio * 100)
            : null
        }
        href={savingHref}
      />
    ) : null;

  if (isRatioMeaningless) {
    return (
      <div data-testid="income-expense-meter" className="space-y-3">
        <dl data-testid="meter-expense-only" className="space-y-1">
          <dt className="text-xs text-muted-foreground">{tTotal('expense')}</dt>
          <dd data-testid="meter-expense" className="text-2xl font-semibold tabular-nums">
            {formatCurrency(expense)}
          </dd>
        </dl>
        <p className="text-xs text-muted-foreground">
          {t('income')}{' '}
          <span data-testid="meter-income" className="tabular-nums">
            {formatCurrency(income)}
          </span>
          {upcomingLabel ? (
            <>
              {' · '}
              <span data-testid="meter-upcoming-income" className="tabular-nums text-income">
                {upcomingLabel}
              </span>
            </>
          ) : null}
        </p>
        {savingLine}
      </div>
    );
  }

  return (
    <div data-testid="income-expense-meter" className="space-y-3">
      <div className="flex items-end justify-between gap-2">
        <span className="text-xs text-muted-foreground">{t('title')}</span>
        <span
          data-testid="meter-percent"
          className={cn('text-2xl font-semibold', isOver ? 'text-expense' : 'text-foreground')}
        >
          {percent !== null ? `${percent}%` : '—'}
        </span>
      </div>

      <div
        role="meter"
        aria-label={t('title')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? 0}
        aria-valuetext={percent !== null ? t('valueText', { percent }) : t('noIncome')}
        className="flex h-3 w-full overflow-hidden rounded-full bg-expense/15"
      >
        <div
          data-testid="meter-fill"
          className={cn(
            'h-full bg-expense transition-[width]',
            saving > 0 ? 'rounded-l-full' : 'rounded-full'
          )}
          style={{ width: fillWidth }}
        />
        {saving > 0 && (
          <div
            data-testid="meter-saving-fill"
            className="h-full rounded-r-full bg-saving transition-[width]"
            style={{ width: savingWidth }}
          />
        )}
      </div>

      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-muted/50 px-3 py-2">
          <dt className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2 w-2 shrink-0 rounded-full bg-expense/25" />
            {t('income')}
          </dt>
          <dd data-testid="meter-income" className="mt-0.5 text-sm font-semibold tabular-nums">
            {formatCurrency(income)}
          </dd>
          {upcomingLabel ? (
            <dd data-testid="meter-upcoming-income" className="mt-0.5 tabular-nums text-income">
              {upcomingLabel}
            </dd>
          ) : null}
        </div>
        <div className="rounded-lg bg-muted/50 px-3 py-2">
          <dt className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2 w-2 shrink-0 rounded-full bg-expense" />
            {t('expense')}
          </dt>
          <dd data-testid="meter-expense" className="mt-0.5 text-sm font-semibold tabular-nums">
            {formatCurrency(expense)}
          </dd>
        </div>
      </dl>

      {savingLine}

      <div
        data-testid="meter-status"
        className="flex min-h-10 items-center justify-between gap-2 rounded-lg break-keep bg-muted/50 px-3 py-2 text-sm font-semibold"
      >
        {!hasIncome ? (
          <span className="text-muted-foreground">{t('empty')}</span>
        ) : isOver ? (
          <span>
            🚨 <span className="text-muted-foreground">{t('overPrefix')}</span>
            <span className="font-extrabold tabular-nums text-expense">
              {formatCurrency(expense - income)}
            </span>
            <span className="text-muted-foreground">{t('overSuffix')}</span>
          </span>
        ) : left < 0 ? (
          // 많이 모은 달이므로 경고(🚨·지출 색)로 말하지 않는다
          <span>
            <span className="text-muted-foreground">{t('outflowOverPrefix')}</span>
            <span className="font-extrabold tabular-nums">{formatCurrency(-left)}</span>
            <span className="text-muted-foreground">{t('outflowOverSuffix')}</span>
          </span>
        ) : (
          <span>
            😎 <span className="text-muted-foreground">{t('leftPrefix')}</span>
            <span className="font-extrabold tabular-nums text-income">{formatCurrency(left)}</span>
          </span>
        )}
      </div>
    </div>
  );
}

type SavingLineProps = {
  amount: number;
  /** 수입 대비 비율(%). 수입이 없거나 비율이 의미 없으면 null */
  percent: number | null;
  href?: string;
};

/** "모은 돈 1,500,000원 · 수입의 30%" 한 줄. href 가 있으면 누를 수 있다. */
function SavingLine({ amount, percent, href }: SavingLineProps) {
  const t = useTranslations('dashboard.meter');
  const className = 'flex min-h-10 items-center gap-1.5 rounded-lg bg-saving/10 px-3 py-2 text-xs';
  const content = (
    <>
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-saving" />
      <span className="shrink-0 text-muted-foreground">{t('saving')}</span>
      {/* 좁으면 금액을 자르지 않고 비율을 다음 줄로 내린다 */}
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
        <span className="text-sm font-semibold tabular-nums">{formatCurrency(amount)}</span>
        {percent !== null && (
          <span className="tabular-nums text-muted-foreground">
            · {t('savingShare', { percent })}
          </span>
        )}
      </span>
    </>
  );

  if (!href) {
    return (
      <div data-testid="meter-saving" className={className}>
        {content}
      </div>
    );
  }
  return (
    <Link
      href={href}
      data-testid="meter-saving"
      className={cn(className, 'transition-colors hover:bg-saving/15')}
    >
      {content}
      <span className="sr-only">{t('savingLink')}</span>
      <ChevronRight size={14} aria-hidden className="ml-auto shrink-0 text-muted-foreground" />
    </Link>
  );
}
