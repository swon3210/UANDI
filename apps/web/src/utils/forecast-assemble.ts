import dayjs from 'dayjs';
import type { RecurrenceLabels } from '@uandi/cashbook-core/utils/recurrence';
import type { CashbookCategory } from '@/types';
import { buildRecurrenceOccurrences } from './cashflow';
import {
  FORECAST_HORIZON_MONTHS,
  buildForecast,
  forecastRange,
  remainingVariable,
  variableAverageByMonth,
  variableBudgetByMonth,
  type Forecast,
  type ForecastAnchor,
  type ForecastInputEntry,
  type ForecastInputPlan,
  type VariableBasis,
  type VariableBudgetPlan,
} from './forecast';

// 조회한 원재료 → 예측. 화면 훅(useForecast), 말랑이 확인 카드(useAssistant), 말랑이 서버 읽기
// (assistant-data의 read_forecast)가 같은 함수를 써서 같은 숫자를 낸다.
// 명세: docs/pages/inner/cashbook-forecast.md 「변동 지출 근거」

/** 평균 근거로 쓸 지난 꽉 찬 달 수 */
export const FORECAST_AVERAGE_MONTHS = 3;

export type ForecastRawCategory = Pick<CashbookCategory, 'id' | 'name' | 'group' | 'recurrence'>;

export type ForecastRaw = {
  today: Date;
  anchor: ForecastAnchor | null;
  /** forecastEntriesFrom ~ 기간 끝의 실제 내역 */
  entries: ForecastInputEntry[];
  /** status === 'predicted'인 계획 */
  plans: ForecastInputPlan[];
  categories: ForecastRawCategory[];
  /** 예산 플랜(올해·기간 끝 해, 올해가 없으면 전년도) */
  budgetPlans: VariableBudgetPlan[];
  /** needsPastEntries일 때만: 지난 꽉 찬 3개월의 내역. 아니면 null */
  pastEntries: ForecastInputEntry[] | null;
  /** 정기 발생 라벨 로케일. 생략하면 한국어 */
  recurrenceLabels?: RecurrenceLabels;
};

/** 평균 근거 조회 기간: 이번 달 1일 기준 지난 꽉 찬 3개월 */
export function forecastAverageRange(today: Date): { from: Date; to: Date } {
  const monthStart = dayjs(today).startOf('month');
  return {
    from: monthStart.subtract(FORECAST_AVERAGE_MONTHS, 'month').toDate(),
    to: monthStart.subtract(1, 'millisecond').toDate(),
  };
}

/** 정기 발생이 예측에 포함되는 카테고리(이름) — 변동 지출에서 뺀다. */
function recurrenceCoveredNames(categories: ForecastRawCategory[]): Set<string> {
  const out = new Set<string>();
  for (const c of categories) {
    const r = c.recurrence;
    if (r?.enabled && (r.expectedAmount ?? 0) > 0) out.add(c.name);
  }
  return out;
}

/** 변동 지출 근거에 쓰는 값들. 정기 발생으로 이미 잡힌 카테고리는 뺀다. */
function variableContext(raw: Omit<ForecastRaw, 'pastEntries'>) {
  const { today, categories } = raw;
  const start = dayjs(today).startOf('day');
  const covered = recurrenceCoveredNames(categories);
  const variableIds = new Set(
    categories.filter((c) => c.group === 'expense' && !covered.has(c.name)).map((c) => c.id)
  );
  const isVariableExpense = (e: ForecastInputEntry) =>
    e.type === 'expense' && !covered.has(e.category);

  const monthStart = start.startOf('month');
  let spentThisMonth = 0;
  for (const e of raw.entries) {
    const d = dayjs(e.date);
    if (isVariableExpense(e) && !d.isBefore(monthStart) && !d.isAfter(start, 'day')) {
      spentThisMonth += e.amount;
    }
  }
  const budgetByMonth = variableBudgetByMonth(today, raw.budgetPlans, variableIds);
  return { isVariableExpense, spentThisMonth, budgetByMonth };
}

/**
 * 지난 3개월 내역이 필요한가: 예산 플랜이 하나도 없거나(평균 근거), 이번 달 예산을 다 썼을 때
 * (말일까지는 평균 속도로 잡는다). 필요할 때만 읽어 조회를 아낀다.
 */
export function needsPastEntries(raw: Omit<ForecastRaw, 'pastEntries'>): boolean {
  if (raw.budgetPlans.length === 0) return true;
  if (dayjs(raw.today).isSame(dayjs(raw.today).endOf('month'), 'day')) return false;
  const { budgetByMonth, spentThisMonth } = variableContext(raw);
  if (!Object.values(budgetByMonth).some((v) => v > 0)) return false;
  return remainingVariable(raw.today, { byMonth: budgetByMonth, spentThisMonth }) <= 0;
}

export function assembleForecast(raw: ForecastRaw): Forecast {
  const { today, categories } = raw;
  const { start } = forecastRange(today);
  const { isVariableExpense, spentThisMonth, budgetByMonth } = variableContext(raw);

  const pastTotal = (raw.pastEntries ?? [])
    .filter(isVariableExpense)
    .reduce((s, e) => s + e.amount, 0);
  const monthlyAverage = pastTotal / FORECAST_AVERAGE_MONTHS;

  let basis: VariableBasis = 'none';
  let byMonth: Record<string, number> = {};
  if (raw.budgetPlans.length > 0) {
    byMonth = budgetByMonth;
    basis = Object.values(byMonth).some((v) => v > 0) ? 'budget' : 'none';
  } else if (raw.pastEntries) {
    byMonth = variableAverageByMonth(today, monthlyAverage);
    basis = pastTotal > 0 ? 'average' : 'none';
  }

  const occurrences = buildRecurrenceOccurrences(
    categories,
    { from: start, months: FORECAST_HORIZON_MONTHS },
    raw.recurrenceLabels
  );

  return buildForecast({
    today,
    anchor: raw.anchor,
    entries: raw.entries,
    plans: raw.plans,
    occurrences,
    variable: { basis, byMonth, spentThisMonth, monthlyAverage },
  });
}
