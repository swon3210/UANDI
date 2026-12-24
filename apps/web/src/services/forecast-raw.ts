import dayjs from 'dayjs';
import type { RecurrenceLabels } from '@uandi/cashbook-core/utils/recurrence';
import type {
  CashbookCategory,
  CashbookEntry,
  CashbookPrediction,
  CashflowSettings,
} from '@/types';
import {
  forecastEntriesFrom,
  forecastRange,
  resolveBalanceAnchor,
  type ForecastInputEntry,
  type ForecastInputPlan,
  type VariableBudgetPlan,
} from '@/utils/forecast';
import { forecastAverageRange, type ForecastRaw } from '@/utils/forecast-assemble';
import { getAnnualPlan, getPlanItems } from './annual-plan';
import { getEntriesInRange } from './cashbook';
import { getCashflowSettings } from './cashflow-settings';
import { getActivePredictions } from './predictions';

export function toForecastEntry(e: CashbookEntry): ForecastInputEntry {
  return {
    id: e.id,
    type: e.type,
    amount: e.amount,
    category: e.category,
    description: e.description ?? '',
    date: e.date.toDate(),
  };
}

/** 계획(예측 문서) → 예측 입력. 확정·거절된 것은 뺀다. */
export function toForecastPlans(predictions: CashbookPrediction[]): ForecastInputPlan[] {
  return predictions
    .filter((p) => p.status === 'predicted')
    .map((p) => ({
      id: p.id,
      type: p.type,
      amount: p.amount,
      category: p.category,
      description: p.description,
      date: p.date.toDate(),
    }));
}

/** 설정 문서 → 잔액 기준점 */
export function anchorFromSettings(settings: CashflowSettings | null | undefined) {
  return resolveBalanceAnchor(
    settings
      ? {
          balanceAnchor: settings.balanceAnchor
            ? { amount: settings.balanceAnchor.amount, date: settings.balanceAnchor.date.toDate() }
            : null,
          initialCash: settings.initialCash,
          initialDate: settings.initialDate?.toDate() ?? null,
        }
      : null
  );
}

export type ForecastRawLoaded = {
  raw: ForecastRaw;
  /** 사용자가 만든 계획(자동 예측 제외) — 말랑이가 이름으로 계획을 찾을 때 쓴다 */
  predictions: CashbookPrediction[];
  /** 기간 마지막 날 */
  horizonLast: Date;
};

/**
 * 말랑이 확인 카드(반영 전/후)에 쓸 예측 원재료를 한 번에 읽는다. 화면 훅(useForecast)과 같은 조회를
 * 훅 없이 한다 — 카드를 만드는 순간의 최신 값을 쓰려고 캐시를 거치지 않는다.
 * 명세: docs/pages/inner/cashbook-forecast.md 「말랑이」
 */
export async function loadForecastRaw(
  coupleId: string,
  categories: CashbookCategory[],
  recurrenceLabels?: RecurrenceLabels
): Promise<ForecastRawLoaded> {
  const today = dayjs().startOf('day').toDate();
  const { start, last } = forecastRange(today);
  const horizonEnd = last.endOf('day').toDate();
  const year = start.year();
  const endYear = last.year();

  const [settings, active, plan, endPlan] = await Promise.all([
    getCashflowSettings(coupleId),
    getActivePredictions(coupleId, today),
    getAnnualPlan(coupleId, year),
    endYear !== year ? getAnnualPlan(coupleId, endYear) : Promise.resolve(null),
  ]);
  const anchor = anchorFromSettings(settings);
  const prevPlan = plan ? null : await getAnnualPlan(coupleId, year - 1);

  const [entries, planItems, endPlanItems, prevItems] = await Promise.all([
    getEntriesInRange(coupleId, forecastEntriesFrom(today, anchor), horizonEnd),
    plan ? getPlanItems(coupleId, plan.id) : Promise.resolve(null),
    endPlan ? getPlanItems(coupleId, endPlan.id) : Promise.resolve(null),
    prevPlan ? getPlanItems(coupleId, prevPlan.id) : Promise.resolve(null),
  ]);

  const budgetPlans: VariableBudgetPlan[] = [];
  if (planItems) budgetPlans.push({ year, items: planItems });
  if (endPlanItems) budgetPlans.push({ year: endYear, items: endPlanItems });
  if (prevItems) budgetPlans.push({ year: year - 1, items: prevItems });

  let pastEntries: ForecastRaw['pastEntries'] = null;
  if (budgetPlans.length === 0) {
    const { from, to } = forecastAverageRange(today);
    pastEntries = (await getEntriesInRange(coupleId, from, to)).map(toForecastEntry);
  }

  const predictions = active.filter((p) => p.source !== 'auto');
  return {
    raw: {
      today,
      anchor,
      entries: entries.map(toForecastEntry),
      plans: toForecastPlans(predictions),
      categories,
      budgetPlans,
      pastEntries,
      recurrenceLabels,
    },
    predictions,
    horizonLast: last.toDate(),
  };
}
