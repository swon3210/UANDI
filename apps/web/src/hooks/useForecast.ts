'use client';

import { useMemo } from 'react';
import dayjs from 'dayjs';
import { useRecurrenceLabels } from '@/i18n/cashbook-labels';
import { buildRecurrenceOccurrences } from '@/utils/cashflow';
import {
  FORECAST_HORIZON_MONTHS,
  buildForecast,
  forecastEntriesFrom,
  forecastRange,
  resolveBalanceAnchor,
  variableAverageByMonth,
  variableBudgetByMonth,
  type Forecast,
  type ForecastInputEntry,
  type VariableBasis,
  type VariableBudgetPlan,
} from '@/utils/forecast';
import type {
  CashbookCategory,
  CashbookEntry,
  CashbookPrediction,
  CashflowSettings,
} from '@/types';
import { useCashflowSettings } from './useCashflowSettings';
import { useCashbookEntriesInRange } from './useCashbook';
import { useActivePredictions } from './usePredictions';
import { useCashbookCategories } from './useCashbookCategories';
import { useAnnualPlan, useAnnualPlanItems, usePreviousYearPlan } from './useAnnualPlan';

/** 평균 근거로 쓸 지난 꽉 찬 달 수 */
const AVERAGE_MONTHS = 3;

export type ForecastResult = {
  forecast: Forecast | null;
  /** 오늘(기간 첫날) */
  today: Date;
  /** 기간 마지막 날 */
  horizonLast: Date;
  settings: CashflowSettings | null;
  categories: CashbookCategory[];
  /** 계획 수정 시트용 — 예측 id → 원본 */
  plansById: Map<string, CashbookPrediction>;
  isLoading: boolean;
};

/** 정기 발생이 예측에 포함되는 카테고리(이름) — 변동 지출에서 뺀다. */
function recurrenceCoveredNames(categories: CashbookCategory[]): Set<string> {
  const out = new Set<string>();
  for (const c of categories) {
    const r = c.recurrence;
    if (r?.enabled && (r.expectedAmount ?? 0) > 0) out.add(c.name);
  }
  return out;
}

function toInputEntry(e: CashbookEntry): ForecastInputEntry {
  return {
    id: e.id,
    type: e.type,
    amount: e.amount,
    category: e.category,
    description: e.description ?? '',
    date: e.date.toDate(),
  };
}

/**
 * 현금흐름 — 앞으로의 돈. 조회를 모아 `buildForecast`에 넘긴다.
 * 명세: docs/pages/inner/cashbook-forecast.md 「조회」「변동 지출 근거」
 */
export function useForecast(coupleId: string | null): ForecastResult {
  const today = useMemo(() => dayjs().startOf('day').toDate(), []);
  const { start, last } = useMemo(() => forecastRange(today), [today]);
  const horizonEnd = useMemo(() => last.endOf('day').toDate(), [last]);

  const { data: settings, isLoading: settingsLoading } = useCashflowSettings(coupleId);
  const anchor = useMemo(
    () =>
      resolveBalanceAnchor(
        settings
          ? {
              balanceAnchor: settings.balanceAnchor
                ? {
                    amount: settings.balanceAnchor.amount,
                    date: settings.balanceAnchor.date.toDate(),
                  }
                : null,
              initialCash: settings.initialCash,
              initialDate: settings.initialDate?.toDate() ?? null,
            }
          : null
      ),
    [settings]
  );

  // 기준점을 알아야 조회 시작일이 정해진다 — 설정을 읽은 뒤에 조회한다.
  const entriesFrom = useMemo(() => forecastEntriesFrom(today, anchor), [today, anchor]);
  const { data: entries, isLoading: entriesLoading } = useCashbookEntriesInRange(
    settingsLoading ? null : coupleId,
    entriesFrom,
    horizonEnd
  );
  const { data: predictions, isLoading: plansLoading } = useActivePredictions(coupleId, today);
  const { data: categories, isLoading: categoriesLoading } = useCashbookCategories(coupleId);

  // ── 예산 플랜: 올해, 기간 끝 해(다르면), 전년도(올해 플랜이 없을 때의 대체) ──
  const year = start.year();
  const endYear = last.year();
  const { data: plan, isLoading: planLoading } = useAnnualPlan(coupleId, year);
  const { data: endPlan } = useAnnualPlan(endYear !== year ? coupleId : null, endYear);
  const { data: planItems, isLoading: itemsLoading } = useAnnualPlanItems(
    coupleId,
    plan?.id ?? null
  );
  const { data: endPlanItems } = useAnnualPlanItems(coupleId, endPlan?.id ?? null);
  const { data: prevYear, isLoading: prevLoading } = usePreviousYearPlan(
    !planLoading && !plan ? coupleId : null,
    year
  );

  const budgetPlans = useMemo<VariableBudgetPlan[]>(() => {
    const out: VariableBudgetPlan[] = [];
    if (plan && planItems) out.push({ year, items: planItems });
    if (endPlan && endPlanItems) out.push({ year: endYear, items: endPlanItems });
    if (!plan && prevYear) out.push({ year: year - 1, items: prevYear.items });
    return out;
  }, [plan, planItems, endPlan, endPlanItems, prevYear, year, endYear]);

  // ── 평균 근거: 예산 플랜이 하나도 없을 때만 지난 3개의 꽉 찬 달을 조회한다 ──
  const noBudget = !planLoading && !prevLoading && !plan && !prevYear && !endPlan;
  const avgFrom = useMemo(
    () => start.startOf('month').subtract(AVERAGE_MONTHS, 'month').toDate(),
    [start]
  );
  const avgTo = useMemo(() => start.startOf('month').subtract(1, 'millisecond').toDate(), [start]);
  const { data: pastEntries } = useCashbookEntriesInRange(
    noBudget ? coupleId : null,
    avgFrom,
    avgTo
  );

  const recurrenceLabels = useRecurrenceLabels();

  const forecast = useMemo<Forecast | null>(() => {
    if (!entries || !predictions || !categories) return null;

    const covered = recurrenceCoveredNames(categories);
    const variableIds = new Set(
      categories.filter((c) => c.group === 'expense' && !covered.has(c.name)).map((c) => c.id)
    );
    const isVariableExpense = (e: CashbookEntry) =>
      e.type === 'expense' && !covered.has(e.category);

    const monthStart = start.startOf('month');
    let spentThisMonth = 0;
    for (const e of entries) {
      const d = dayjs(e.date.toDate());
      if (isVariableExpense(e) && !d.isBefore(monthStart) && !d.isAfter(start, 'day')) {
        spentThisMonth += e.amount;
      }
    }

    let basis: VariableBasis = 'none';
    let byMonth: Record<string, number> = {};
    if (budgetPlans.length > 0) {
      byMonth = variableBudgetByMonth(today, budgetPlans, variableIds);
      basis = Object.values(byMonth).some((v) => v > 0) ? 'budget' : 'none';
    } else if (pastEntries) {
      const total = pastEntries.filter(isVariableExpense).reduce((s, e) => s + e.amount, 0);
      byMonth = variableAverageByMonth(today, total / AVERAGE_MONTHS);
      basis = total > 0 ? 'average' : 'none';
    }

    const occurrences = buildRecurrenceOccurrences(
      categories,
      { from: start, months: FORECAST_HORIZON_MONTHS },
      recurrenceLabels
    );

    return buildForecast({
      today,
      anchor,
      entries: entries.map(toInputEntry),
      plans: predictions
        .filter((p) => p.status === 'predicted')
        .map((p) => ({
          id: p.id,
          type: p.type,
          amount: p.amount,
          category: p.category,
          description: p.description,
          date: p.date.toDate(),
        })),
      occurrences,
      variable: { basis, byMonth, spentThisMonth },
    });
  }, [
    entries,
    predictions,
    categories,
    budgetPlans,
    pastEntries,
    today,
    start,
    anchor,
    recurrenceLabels,
  ]);

  const plansById = useMemo(
    () => new Map((predictions ?? []).map((p) => [p.id, p] as const)),
    [predictions]
  );

  return {
    forecast,
    today,
    horizonLast: last.toDate(),
    settings: settings ?? null,
    categories: categories ?? [],
    plansById,
    isLoading:
      settingsLoading ||
      entriesLoading ||
      plansLoading ||
      categoriesLoading ||
      planLoading ||
      itemsLoading ||
      !forecast,
  };
}
