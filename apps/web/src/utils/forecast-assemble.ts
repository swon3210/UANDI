import dayjs from 'dayjs';
import type { RecurrenceLabels } from '@uandi/cashbook-core/utils/recurrence';
import type { CashbookCategory } from '@/types';
import { buildRecurrenceOccurrences } from './cashflow';
import {
  FORECAST_HORIZON_MONTHS,
  buildForecast,
  forecastRange,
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
  /** 예산 플랜이 하나도 없을 때만: 지난 꽉 찬 3개월의 내역. 아니면 null */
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

export function assembleForecast(raw: ForecastRaw): Forecast {
  const { today, categories } = raw;
  const { start } = forecastRange(today);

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

  let basis: VariableBasis = 'none';
  let byMonth: Record<string, number> = {};
  if (raw.budgetPlans.length > 0) {
    byMonth = variableBudgetByMonth(today, raw.budgetPlans, variableIds);
    basis = Object.values(byMonth).some((v) => v > 0) ? 'budget' : 'none';
  } else if (raw.pastEntries) {
    const total = raw.pastEntries.filter(isVariableExpense).reduce((s, e) => s + e.amount, 0);
    byMonth = variableAverageByMonth(today, total / FORECAST_AVERAGE_MONTHS);
    basis = total > 0 ? 'average' : 'none';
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
    variable: { basis, byMonth, spentThisMonth },
  });
}
