import dayjs from 'dayjs';
import type {
  ForecastProposalPlan,
  ForecastSnapshot,
} from '@/components/cashbook/assistant/assistant-types';
import { viewForecast, type Forecast, type ForecastInputPlan } from '@/utils/forecast';
import type { PlanChanges } from './protocol';

/**
 * 말랑이의 계획·잔액 제안을 확인 카드로 만드는 순수 함수들
 * (docs/pages/inner/cashbook-forecast.md 「브라우저 처리」).
 */

const YMD = 'YYYY-MM-DD';

/**
 * 예측 → 카드에 담는 요약(직렬화 가능한 값만). 오늘 ~ 3개월 뒤를 담고, 계획 날짜(planDates)가 더 뒤면
 * 그날까지 늘린다 — 먼 계획도 반영 전/후가 달라 보여야 한다. 예측 기간 밖 날짜는 무시한다.
 */
export function toForecastSnapshot(forecast: Forecast, planDates: string[] = []): ForecastSnapshot {
  const horizonKey = forecast.days[forecast.days.length - 1].key;
  const furthest = planDates
    .filter((d) => d <= horizonKey)
    .sort()
    .at(-1);
  const view = viewForecast(forecast, furthest);
  const untilKey = dayjs(view.until).format(YMD);
  const days = forecast.days.filter((d) => d.key <= untilKey);
  const end = days[days.length - 1];
  return {
    mode: forecast.mode,
    series: days.map((d) => d.balance),
    startDate: dayjs(forecast.days[0].date).format(YMD),
    end: { date: end.key, balance: end.balance },
    lowest: { date: dayjs(view.lowest.date).format(YMD), balance: view.lowest.balance },
  };
}

type PlanLike = { id: string; description: string; date: Date };

/** 설명에 이름이 들어 있고(대소문자·공백 무시), 날짜를 말했으면 그 날짜인 계획 */
export function matchPlans<T extends PlanLike>(
  plans: T[],
  target: { name: string; date: string | null }
): T[] {
  const squash = (value: string) => value.replace(/\s+/g, '').toLowerCase();
  const name = squash(target.name);
  return plans.filter(
    (p) =>
      squash(p.description).includes(name) &&
      (target.date === null || dayjs(p.date).format(YMD) === target.date)
  );
}

type CategoryLike = { name: string; group: string };

/**
 * 계획의 카테고리: 같은 구분(수입/지출)에서 이름이 같은 것, 없으면 그 구분의 첫 카테고리
 * (계획 시트의 기본값과 같다). 그 구분에 카테고리가 하나도 없으면 null.
 */
export function resolvePlanCategory(
  categories: CategoryLike[],
  type: 'income' | 'expense',
  wanted: string | null
): string | null {
  const inGroup = categories.filter((c) => c.group === type);
  if (wanted) {
    const exact = inGroup.find((c) => c.name === wanted.trim());
    if (exact) return exact.name;
  }
  return inGroup[0]?.name ?? null;
}

/**
 * 계획 수정 값을 지금 계획에 반영한다. 카테고리는 말했으면 그 이름으로 찾고, 구분(수입/지출)만 바뀌어
 * 지금 카테고리가 맞지 않으면 새 구분의 첫 카테고리로 바꾼다. 카테고리를 못 정하면 null.
 */
export function applyPlanChanges(
  current: ForecastProposalPlan,
  changes: PlanChanges,
  categories: CategoryLike[]
): ForecastProposalPlan | null {
  const type = changes.type ?? current.type;
  const currentFits = categories.some((c) => c.name === current.category && c.group === type);
  const category =
    changes.category !== null
      ? resolvePlanCategory(categories, type, changes.category)
      : currentFits
        ? current.category
        : resolvePlanCategory(categories, type, null);
  if (!category) return null;
  return {
    name: changes.name ?? current.name,
    type,
    amount: changes.amount ?? current.amount,
    date: changes.date ?? current.date,
    category,
  };
}

export function isSamePlan(a: ForecastProposalPlan, b: ForecastProposalPlan): boolean {
  return (
    a.name === b.name &&
    a.type === b.type &&
    a.amount === b.amount &&
    a.date === b.date &&
    a.category === b.category
  );
}

/** 카드의 계획 → 예측 입력(반영 후 계산용) */
export function toInputPlan(id: string, plan: ForecastProposalPlan): ForecastInputPlan {
  return {
    id,
    type: plan.type,
    amount: plan.amount,
    category: plan.category,
    description: plan.name,
    date: dayjs(plan.date).startOf('day').toDate(),
  };
}
