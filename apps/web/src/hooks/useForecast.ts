'use client';

import { useMemo } from 'react';
import dayjs from 'dayjs';
import { useRecurrenceLabels } from '@/i18n/cashbook-labels';
import {
  forecastEntriesFrom,
  forecastRange,
  type Forecast,
  type VariableBudgetPlan,
} from '@/utils/forecast';
import { assembleForecast, forecastAverageRange } from '@/utils/forecast-assemble';
import { anchorFromSettings, toForecastEntry, toForecastPlans } from '@/services/forecast-raw';
import type { CashbookCategory, CashbookPrediction, CashflowSettings } from '@/types';
import { useCashflowSettings } from './useCashflowSettings';
import { useCashbookEntriesInRange } from './useCashbook';
import { useActivePredictions } from './usePredictions';
import { useCashbookCategories } from './useCashbookCategories';
import { useAnnualPlan, useAnnualPlanItems, usePreviousYearPlan } from './useAnnualPlan';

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

/**
 * 현금흐름 — 앞으로의 돈. 조회를 모아 `buildForecast`에 넘긴다.
 * 명세: docs/pages/inner/cashbook-forecast.md 「조회」「변동 지출 근거」
 */
export function useForecast(coupleId: string | null): ForecastResult {
  const today = useMemo(() => dayjs().startOf('day').toDate(), []);
  const { start, last } = useMemo(() => forecastRange(today), [today]);
  const horizonEnd = useMemo(() => last.endOf('day').toDate(), [last]);

  const { data: settings, isLoading: settingsLoading } = useCashflowSettings(coupleId);
  const anchor = useMemo(() => anchorFromSettings(settings), [settings]);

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
  const avgRange = useMemo(() => forecastAverageRange(today), [today]);
  const { data: pastEntries } = useCashbookEntriesInRange(
    noBudget ? coupleId : null,
    avgRange.from,
    avgRange.to
  );

  const recurrenceLabels = useRecurrenceLabels();

  const forecast = useMemo<Forecast | null>(() => {
    if (!entries || !predictions || !categories) return null;
    return assembleForecast({
      today,
      anchor,
      entries: entries.map(toForecastEntry),
      plans: toForecastPlans(predictions),
      categories,
      budgetPlans,
      pastEntries:
        budgetPlans.length === 0 && pastEntries ? pastEntries.map(toForecastEntry) : null,
      recurrenceLabels,
    });
  }, [entries, predictions, categories, budgetPlans, pastEntries, today, anchor, recurrenceLabels]);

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
