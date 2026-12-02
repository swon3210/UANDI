import {
  collection,
  query,
  where,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { getDb } from '@/lib/firebase/config';
import type { AnnualPlan, AnnualPlanItem, AnnualPlanRevision, CashbookCategory } from '@/types';

function plansCol(coupleId: string) {
  return collection(getDb(), `couples/${coupleId}/annualPlans`);
}

function itemsCol(coupleId: string, planId: string) {
  return collection(getDb(), `couples/${coupleId}/annualPlans/${planId}/items`);
}

function revisionsCol(coupleId: string, planId: string) {
  return collection(getDb(), `couples/${coupleId}/annualPlans/${planId}/revisions`);
}

// ── AnnualPlan CRUD ──

export async function getAnnualPlan(coupleId: string, year: number): Promise<AnnualPlan | null> {
  const q = query(plansCol(coupleId), where('year', '==', year));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...d.data() } as AnnualPlan;
}

export async function createAnnualPlan(
  coupleId: string,
  year: number,
  createdBy: string
): Promise<string> {
  const planId = `plan-${year}`;
  const ref = doc(plansCol(coupleId), planId);
  await setDoc(ref, {
    id: planId,
    coupleId,
    year,
    createdBy,
    updatedAt: Timestamp.now(),
    createdAt: Timestamp.now(),
  });
  return planId;
}

/** 미완 위저드의 마지막 단계를 플랜 문서에 기록한다(이어서 하기). 완료 시 null로 지운다. */
export async function updateAnnualPlanWizardProgress(
  coupleId: string,
  planId: string,
  progress: { wizardLastStep: string | null; wizardMode: 'quick' | 'full' | null }
): Promise<void> {
  await updateDoc(doc(plansCol(coupleId), planId), {
    wizardLastStep: progress.wizardLastStep,
    wizardMode: progress.wizardMode,
    updatedAt: Timestamp.now(),
  });
}

/**
 * 손대지 않은 플랜(모든 항목 금액 0, 리비전 없음)이면 항목과 플랜을 지우고 true.
 * 위저드 인트로에서 바로 나갔을 때 0원짜리 빈 플랜이 남지 않게 한다.
 */
export async function deleteAnnualPlanIfUntouched(
  coupleId: string,
  planId: string
): Promise<boolean> {
  const [itemsSnap, revisionsSnap] = await Promise.all([
    getDocs(itemsCol(coupleId, planId)),
    getDocs(revisionsCol(coupleId, planId)),
  ]);
  if (!revisionsSnap.empty) return false;
  const touched = itemsSnap.docs.some((d) => {
    const amounts = (d.data() as { monthlyAmounts?: number[] }).monthlyAmounts ?? [];
    return amounts.some((v) => v !== 0);
  });
  if (touched) return false;

  const batch = writeBatch(getDb());
  for (const d of itemsSnap.docs) batch.delete(d.ref);
  batch.delete(doc(plansCol(coupleId), planId));
  await batch.commit();
  return true;
}

// ── AnnualPlanItem helpers ──

export function spreadAnnualEvenly(annual: number): {
  monthlyAmounts: number[];
  baseMonthlyAmount: number;
  annualAmount: number;
} {
  const safe = Math.max(0, Math.round(annual));
  const base = Math.floor(safe / 12);
  const remainder = safe - base * 12;
  const monthly = Array(12).fill(base);
  if (remainder !== 0) monthly[11] = base + remainder;
  return { monthlyAmounts: monthly, baseMonthlyAmount: base, annualAmount: safe };
}

/** 월 금액 하나로 12개월을 채운다(정기 항목의 "월 평균" 입력). */
export function spreadMonthlyEvenly(monthly: number): {
  monthlyAmounts: number[];
  baseMonthlyAmount: number;
  annualAmount: number;
} {
  const safe = Math.max(0, Math.round(monthly));
  return { monthlyAmounts: Array(12).fill(safe), baseMonthlyAmount: safe, annualAmount: safe * 12 };
}

/** 플랜 항목 문서 id. 카테고리 하나에 항목 하나라 id가 정해져 있다. */
export function planItemId(planId: string, categoryId: string): string {
  return `item-${planId}-${categoryId}`;
}

/** 카테고리 하나의 예산 금액. 월 평균 또는 연간 총액 중 하나로 정한다. */
export type CategoryBudgetAmount =
  | { kind: 'monthly'; value: number }
  | { kind: 'annual'; value: number };

/** 예산 한 건의 상한 (AnnualPlanItemForm과 같다) */
export const BUDGET_AMOUNT_MAX = 1_000_000_000;

// ── AnnualPlanItem CRUD ──

export async function getPlanItems(coupleId: string, planId: string): Promise<AnnualPlanItem[]> {
  const snap = await getDocs(itemsCol(coupleId, planId));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AnnualPlanItem);
}

export async function upsertPlanItem(
  coupleId: string,
  planId: string,
  itemId: string,
  data: Omit<AnnualPlanItem, 'id'>
): Promise<void> {
  const ref = doc(itemsCol(coupleId, planId), itemId);
  await setDoc(ref, { id: itemId, ...data, updatedAt: Timestamp.now() }, { merge: true });
}

export async function updatePlanItemAmount(
  coupleId: string,
  planId: string,
  itemId: string,
  data: {
    monthlyAmounts?: number[];
    inputMode?: 'regular' | 'irregular';
    baseMonthlyAmount?: number | null;
    annualAmount?: number;
  }
): Promise<void> {
  const ref = doc(itemsCol(coupleId, planId), itemId);
  const patch: Record<string, unknown> = { ...data, updatedAt: Timestamp.now() };
  if (data.monthlyAmounts && data.annualAmount === undefined) {
    patch.annualAmount = data.monthlyAmounts.reduce((s, v) => s + v, 0);
  }
  await updateDoc(ref, patch);
}

export async function deletePlanItem(
  coupleId: string,
  planId: string,
  itemId: string
): Promise<void> {
  const ref = doc(itemsCol(coupleId, planId), itemId);
  await deleteDoc(ref);
}

export async function bulkUpdatePlanItems(
  coupleId: string,
  planId: string,
  updates: { itemId: string; monthlyAmounts: number[] }[]
): Promise<void> {
  const batch = writeBatch(getDb());
  for (const { itemId, monthlyAmounts } of updates) {
    const ref = doc(itemsCol(coupleId, planId), itemId);
    const annualAmount = monthlyAmounts.reduce((s, v) => s + v, 0);
    batch.update(ref, {
      monthlyAmounts,
      annualAmount,
      updatedAt: Timestamp.now(),
    });
  }
  await batch.commit();
}

/**
 * 모든 카테고리에 대해 plan item 이 존재하도록 보장한다.
 * - 카테고리는 있는데 item 이 없으면 0으로 채운 item 생성
 * - item 이 있지만 monthlyAmounts 가 깨졌으면(길이≠12) 0으로 치유
 * 변경이 있었으면 true 를 반환한다(호출부에서 쿼리 무효화 판단용).
 */
export async function ensurePlanItems(
  coupleId: string,
  planId: string,
  categories: CashbookCategory[],
  items: AnnualPlanItem[]
): Promise<boolean> {
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const existing = new Set(items.map((i) => i.categoryId));
  const missing = categories.filter((c) => !existing.has(c.id));
  const broken = items.filter(
    (it) =>
      categoriesById.has(it.categoryId) &&
      (!Array.isArray(it.monthlyAmounts) || it.monthlyAmounts.length !== 12)
  );
  if (missing.length === 0 && broken.length === 0) return false;

  await Promise.all([
    ...missing.map((cat) =>
      upsertPlanItem(coupleId, planId, planItemId(planId, cat.id), {
        planId,
        coupleId,
        categoryId: cat.id,
        group: cat.group,
        subGroup: cat.subGroup,
        monthlyAmounts: Array(12).fill(0),
        inputMode: 'irregular',
        baseMonthlyAmount: null,
        annualAmount: 0,
        ownerUid: null,
        updatedAt: Timestamp.now(),
      })
    ),
    ...broken.map((it) => {
      const cat = categoriesById.get(it.categoryId)!;
      return upsertPlanItem(coupleId, planId, it.id, {
        planId,
        coupleId,
        categoryId: it.categoryId,
        group: it.group ?? cat.group,
        subGroup: it.subGroup ?? cat.subGroup,
        monthlyAmounts: Array(12).fill(0),
        inputMode: it.inputMode ?? 'irregular',
        baseMonthlyAmount: typeof it.baseMonthlyAmount === 'number' ? it.baseMonthlyAmount : null,
        annualAmount: 0,
        ownerUid: it.ownerUid ?? null,
        updatedAt: Timestamp.now(),
      });
    }),
  ]);
  return true;
}

/**
 * 카테고리 하나의 예산을 정한다. 그 해의 플랜이나 항목이 아직 없으면 만든다.
 *
 * 예산 항목 페이지의 "항목 추가·수정"과 말랑이의 "대화로 예산 하나씩 정하기"가 함께 쓴다.
 * 월 평균이면 12개월을 같은 금액으로, 연간 총액이면 12로 나눠(나머지는 12월) 채운다.
 * 리비전은 만들지 않는다 — 위저드 완료·일괄 수정처럼 "한 번의 편집 묶음"을 기록할 때만 호출 측이 만든다.
 */
export async function setCategoryBudget(
  coupleId: string,
  params: {
    year: number;
    /** 플랜을 새로 만들 때 기록할 작성자 */
    createdBy: string;
    category: Pick<CashbookCategory, 'id' | 'group' | 'subGroup'>;
    amount: CategoryBudgetAmount;
  }
): Promise<{ planId: string; itemId: string; monthlyAmounts: number[]; annualAmount: number }> {
  const { year, createdBy, category, amount } = params;
  if (!Number.isInteger(amount.value) || amount.value < 0 || amount.value > BUDGET_AMOUNT_MAX) {
    throw new Error('INVALID_BUDGET_AMOUNT');
  }
  const spread =
    amount.kind === 'monthly'
      ? spreadMonthlyEvenly(amount.value)
      : spreadAnnualEvenly(amount.value);
  if (spread.annualAmount > BUDGET_AMOUNT_MAX) throw new Error('INVALID_BUDGET_AMOUNT');

  const plan = await getAnnualPlan(coupleId, year);
  const planId = plan?.id ?? (await createAnnualPlan(coupleId, year, createdBy));
  const itemId = planItemId(planId, category.id);
  const existing = plan
    ? (await getPlanItems(coupleId, planId)).find((i) => i.id === itemId)
    : null;

  if (existing) {
    // 입력 방식(inputMode)은 그대로 둔다 — 위저드가 그 항목을 어떤 화면으로 보여 줄지에 쓰는 값이다
    await updatePlanItemAmount(coupleId, planId, itemId, spread);
  } else {
    await upsertPlanItem(coupleId, planId, itemId, {
      planId,
      coupleId,
      categoryId: category.id,
      group: category.group,
      subGroup: category.subGroup,
      monthlyAmounts: spread.monthlyAmounts,
      inputMode: 'regular',
      baseMonthlyAmount: spread.baseMonthlyAmount,
      annualAmount: spread.annualAmount,
      ownerUid: null,
      updatedAt: Timestamp.now(),
    });
  }
  return {
    planId,
    itemId,
    monthlyAmounts: spread.monthlyAmounts,
    annualAmount: spread.annualAmount,
  };
}

// ── AnnualPlanRevision CRUD ──

export async function getPlanRevisions(
  coupleId: string,
  planId: string
): Promise<AnnualPlanRevision[]> {
  const snap = await getDocs(revisionsCol(coupleId, planId));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as AnnualPlanRevision)
    .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
}

export async function createPlanRevision(
  coupleId: string,
  planId: string,
  data: Omit<AnnualPlanRevision, 'id' | 'createdAt'>
): Promise<string> {
  const revId = `rev-${Date.now()}`;
  const ref = doc(revisionsCol(coupleId, planId), revId);
  await setDoc(ref, {
    id: revId,
    ...data,
    createdAt: Timestamp.now(),
  });
  return revId;
}

// ── Validation ──

export type AnnualPlanTotals = {
  income: number;
  expense: number;
};

export function totalsFromItems(items: AnnualPlanItem[]): AnnualPlanTotals {
  const totals: AnnualPlanTotals = { income: 0, expense: 0 };
  for (const it of items) {
    if (it.group in totals) {
      totals[it.group as keyof AnnualPlanTotals] += it.annualAmount;
    }
  }
  return totals;
}

/** 한 달의 수입/지출 합계와 잉여(수입 - 지출). */
export type MonthlyFlow = {
  income: number;
  expense: number;
  /** 수입 - 지출. 음수면 그 달은 적자. */
  surplus: number;
};

/** 모든 항목의 monthlyAmounts 를 더해 12개월 캐시플로우를 만든다. */
export function monthlyFlowsFromItems(items: AnnualPlanItem[]): MonthlyFlow[] {
  const flows: MonthlyFlow[] = Array.from({ length: 12 }, () => ({
    income: 0,
    expense: 0,
    surplus: 0,
  }));
  for (const it of items) {
    if (it.group !== 'income' && it.group !== 'expense') continue;
    const amounts = Array.isArray(it.monthlyAmounts) ? it.monthlyAmounts : [];
    for (let m = 0; m < 12; m += 1) {
      flows[m][it.group] += amounts[m] ?? 0;
    }
  }
  for (const f of flows) f.surplus = f.income - f.expense;
  return flows;
}

export type AnnualPlanValidation = {
  ok: boolean;
  /** 연간 부족액. 음수이거나 0이면 연간 기준 통과. */
  deficit: number;
  totals: AnnualPlanTotals;
  /** 12개월 캐시플로우. */
  monthly: MonthlyFlow[];
  /** 들어오는 돈보다 나가는 돈이 많은 달의 인덱스(0=1월). */
  deficitMonths: number[];
};

export function validateAnnualPlan(items: AnnualPlanItem[]): AnnualPlanValidation {
  const totals = totalsFromItems(items);
  const deficit = totals.expense - totals.income;
  const monthly = monthlyFlowsFromItems(items);
  const deficitMonths = monthly.reduce<number[]>((acc, f, i) => {
    if (f.surplus < 0) acc.push(i);
    return acc;
  }, []);
  // 연간 합계도 흑자여야 하고, 매달 들어오는 돈이 나가는 돈을 감당해야 통과.
  const ok = deficit <= 0 && deficitMonths.length === 0;
  return { ok, deficit, totals, monthly, deficitMonths };
}

// ── Previous Year Data ──

export async function getPreviousYearPlan(
  coupleId: string,
  year: number
): Promise<{ plan: AnnualPlan; items: AnnualPlanItem[] } | null> {
  const plan = await getAnnualPlan(coupleId, year - 1);
  if (!plan) return null;
  const items = await getPlanItems(coupleId, plan.id);
  return { plan, items };
}
