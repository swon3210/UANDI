/**
 * 예산 알림 푸시의 순수 로직 (docs/pages/inner/cashbook-notifications.md 「푸시 알림 (FCM)」).
 * firebase-* 를 import 하지 않는다 — functions/test/budget-alert-core.test.mjs 에서 그대로 돌린다.
 *
 * 정책 요약
 *  - 단계는 80%(warn80)·100%(over100) 둘뿐이다.
 *  - 범위(카테고리 id, 'total')마다 한 달에 단계별로 한 번만 알린다. 이미 알린 단계는
 *    couples/{coupleId}/meta/budgetAlerts 에 남기고, 그보다 높은 단계에 처음 닿을 때만 다시 알린다.
 *  - 저축·투자(subGroup 'saving') 카테고리는 알리지 않고 전체 합계에서도 뺀다.
 *  - 지출 한 건이 여러 범위를 건드려도 푸시는 한 건으로 합친다.
 */
import type { PushLocale } from './push-i18n';

export type BudgetStage = 'safe' | 'warn80' | 'over100';
export type AlertStage = Exclude<BudgetStage, 'safe'>;

/** 월 전체 지출 범위의 id */
export const TOTAL_SCOPE = 'total';

const STAGE_RANK: Record<BudgetStage, number> = { safe: 0, warn80: 1, over100: 2 };

/** 저장된 값이 알 수 없는 문자열이어도(예: 예전 단계 이름) 0으로 본다 */
function rankOf(stage: unknown): number {
  return typeof stage === 'string' && stage in STAGE_RANK ? STAGE_RANK[stage as BudgetStage] : 0;
}

export function getBudgetStage(budget: number, actual: number): BudgetStage {
  if (!Number.isFinite(budget) || budget <= 0) return 'safe';
  const ratio = actual / budget;
  if (ratio >= 1.0) return 'over100';
  if (ratio >= 0.8) return 'warn80';
  return 'safe';
}

export type AlertEntry = {
  id?: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
};

export type AlertCategory = {
  id: string;
  name: string;
  group?: string;
  /** 카테고리의 현재 구분. 예산 항목에 복사된 구분은 옛 값일 수 있어 보지 않는다 */
  subGroup?: string;
  parentCategoryId?: string | null;
};

const isSaving = (category: AlertCategory | undefined) => category?.subGroup === 'saving';

/** 지출 내역의 카테고리. 이름은 수입/지출 안에서만 하나라 같은 이름의 수입 카테고리는 건너뛴다. */
const findExpenseCategory = (name: string, categories: AlertCategory[]) =>
  categories.find((c) => c.name === name && c.group !== 'income');

export type AnnualPlanItem = {
  categoryId: string;
  group: 'income' | 'expense';
  monthlyAmounts?: number[];
  monthlyAmount?: number | null;
  annualAmount?: number;
  targetMonths?: number[] | null;
};

export function monthlyBudgetForItem(item: AnnualPlanItem, month: number): number {
  if (Array.isArray(item.monthlyAmounts) && item.monthlyAmounts.length === 12) {
    const v = item.monthlyAmounts[month - 1];
    return typeof v === 'number' ? v : 0;
  }
  if (item.monthlyAmount != null) return item.monthlyAmount;
  if (item.targetMonths && item.targetMonths.length > 0) {
    return item.targetMonths.includes(month)
      ? Math.round((item.annualAmount ?? 0) / item.targetMonths.length)
      : 0;
  }
  if (typeof item.annualAmount === 'number' && item.annualAmount > 0) {
    return Math.round(item.annualAmount / 12);
  }
  return 0;
}

export type ScopeStatus = { stage: BudgetStage; ratio: number };

/**
 * 그 달 내역 전체로 범위별 현재 단계를 계산한다.
 * 자식 카테고리에 올린 지출은 부모 예산 소진율에도 반영한다(spec: 04a-cashbook-categories).
 */
export function computeScopeStatuses(
  entries: AlertEntry[],
  expenseItems: AnnualPlanItem[],
  categories: AlertCategory[],
  month: number
): Map<string, ScopeStatus> {
  const result = new Map<string, ScopeStatus>();
  const status = (budget: number, actual: number): ScopeStatus => ({
    stage: getBudgetStage(budget, actual),
    ratio: Number.isFinite(budget) && budget > 0 ? actual / budget : 0,
  });

  const actualByCat = new Map<string, number>();
  let totalActual = 0;
  for (const e of entries) {
    if (e.type !== 'expense') continue;
    const cat = findExpenseCategory(e.category, categories);
    if (isSaving(cat)) continue;
    totalActual += e.amount;
    if (!cat) continue;
    actualByCat.set(cat.id, (actualByCat.get(cat.id) ?? 0) + e.amount);
    if (cat.parentCategoryId) {
      actualByCat.set(
        cat.parentCategoryId,
        (actualByCat.get(cat.parentCategoryId) ?? 0) + e.amount
      );
    }
  }

  let totalBudget = 0;
  for (const item of expenseItems) {
    if (isSaving(categories.find((c) => c.id === item.categoryId))) continue;
    const budget = monthlyBudgetForItem(item, month);
    totalBudget += budget;
    result.set(item.categoryId, status(budget, actualByCat.get(item.categoryId) ?? 0));
  }
  result.set(TOTAL_SCOPE, status(totalBudget, totalActual));
  return result;
}

/**
 * 새 지출이 건드리는 범위: 본인 카테고리 + (자식이면) 부모 카테고리 + 전체.
 * 저축·투자 내역은 건드리는 범위가 없다.
 * 이 지출과 무관한 카테고리는 이미 한도를 넘었더라도 이번 알림에 끼우지 않는다.
 */
export function affectedScopeIds(entryCategory: string, categories: AlertCategory[]): string[] {
  const ids: string[] = [];
  const cat = findExpenseCategory(entryCategory, categories);
  if (isSaving(cat)) return ids;
  if (cat) {
    ids.push(cat.id);
    if (cat.parentCategoryId) ids.push(cat.parentCategoryId);
  }
  ids.push(TOTAL_SCOPE);
  return ids;
}

/** 그 달에 범위별로 마지막으로 알린 단계 (meta/budgetAlerts 의 months[YYYY-MM]) */
export type NotifiedStages = Record<string, AlertStage>;

export type BudgetAlert = { scopeId: string; stage: AlertStage; ratio: number };

/** 상태 문서의 월 키 */
export function budgetAlertMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * 무엇을 알릴지 정한다. 현재 단계가 그 달에 이미 알린 단계보다 높은 범위만 고른다.
 *  - 같은 단계에서 지출이 더 생겨도, 내역을 나눠 조각이 새로 생겨도 알리지 않는다.
 *  - 지출을 지워 단계가 내려갔다 다시 올라와도 알리지 않는다(기록은 내리지 않는다).
 * alerts 는 심한 순(단계 → 소진율). 알릴 게 없으면 nextNotified 는 null 이다(쓰기 생략).
 */
export function decideBudgetAlerts(
  statuses: Map<string, ScopeStatus>,
  scopeIds: string[],
  notified: Record<string, unknown>
): { alerts: BudgetAlert[]; nextNotified: NotifiedStages | null } {
  const alerts: BudgetAlert[] = [];
  for (const scopeId of new Set(scopeIds)) {
    const status = statuses.get(scopeId);
    if (!status || status.stage === 'safe') continue;
    if (STAGE_RANK[status.stage] <= rankOf(notified[scopeId])) continue;
    alerts.push({ scopeId, stage: status.stage, ratio: status.ratio });
  }
  if (alerts.length === 0) return { alerts, nextNotified: null };

  alerts.sort((a, b) => STAGE_RANK[b.stage] - STAGE_RANK[a.stage] || b.ratio - a.ratio);
  const nextNotified: NotifiedStages = {};
  for (const a of alerts) nextNotified[a.scopeId] = a.stage;
  return { alerts, nextNotified };
}

function leadSentence(alert: BudgetAlert, label: string, locale: PushLocale): string {
  const isTotal = alert.scopeId === TOTAL_SCOPE;
  if (locale === 'en') {
    const subject = isTotal ? "This month's total spending" : `${label} this month`;
    return alert.stage === 'warn80'
      ? `${subject} passed 80% of the budget 🟡`
      : `${subject} went over budget 🔴`;
  }
  // 카테고리 이름 뒤에는 조사를 붙이지 않는다(받침에 따라 이/가가 갈린다).
  if (isTotal) {
    return alert.stage === 'warn80'
      ? '이번 달 전체 지출이 예산의 80%를 넘었어요 🟡'
      : '이번 달 전체 지출이 예산을 넘었어요 🔴';
  }
  return alert.stage === 'warn80'
    ? `이번 달 ${label} 예산의 80%를 넘었어요 🟡`
    : `이번 달 ${label} 예산을 넘었어요 🔴`;
}

/**
 * 푸시 본문 한 건. 가장 심한 것(alerts[0])을 문장으로 쓰고 나머지는 "외 N개"로 줄인다.
 * 알릴 게 없으면 null.
 */
export function buildBudgetAlertBody(
  alerts: BudgetAlert[],
  labelOf: (scopeId: string) => string,
  locale: PushLocale
): string | null {
  if (alerts.length === 0) return null;
  const lead = leadSentence(alerts[0], labelOf(alerts[0].scopeId), locale);
  const rest = alerts.length - 1;
  if (rest === 0) return lead;
  return locale === 'en' ? `${lead} (+${rest} more)` : `${lead} (외 ${rest}개)`;
}
