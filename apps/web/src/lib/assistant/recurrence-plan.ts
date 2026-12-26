import { RECURRENCE_SUBGROUPS, recurrenceSubGroupFor } from '@/constants/default-categories';
import type { CashbookCategory, CategorySubGroup, RecurringSchedule } from '@/types';
import { buildRecurrencePayload, type RecurrenceFormValue } from '@/utils/recurrence-form';
import type { RecurrenceChanges } from './protocol';

/**
 * 말랑이의 고정 지출 등록 — 대화로 정한 정기 발생을 지금 값에 맞춰 푸는 순수 함수들
 * (docs/pages/inner/cashbook-assistant.md 「고정 지출 등록」).
 *
 * 저장 형태는 카테고리 설정 화면과 같다: 폼 값과 같은 모양을 만든 뒤 `buildRecurrencePayload`로 바꾼다.
 */

/**
 * 이 카테고리에 정기 발생을 둘 수 있는지.
 * - 고정 지출·정기 수입이면 그대로 둔다.
 * - 하위 카테고리가 없는 상위 카테고리면 고정 지출(정기 수입)로 옮기면서 둔다.
 * - 그 밖(변동 구분의 하위 카테고리, 하위가 있는 상위)은 둘 수 없다 — 구분을 옮기면 하위까지 어긋난다.
 */
export function recurrencePlacement(
  categories: Pick<CashbookCategory, 'id' | 'parentCategoryId'>[],
  category: Pick<CashbookCategory, 'id' | 'group' | 'subGroup' | 'parentCategoryId'>
): { ok: true; moveTo: CategorySubGroup | null } | { ok: false } {
  if (RECURRENCE_SUBGROUPS.includes(category.subGroup)) return { ok: true, moveTo: null };
  const hasChildren = categories.some((c) => c.parentCategoryId === category.id);
  if (category.parentCategoryId !== null || hasChildren) return { ok: false };
  return { ok: true, moveTo: recurrenceSubGroupFor(category.group) };
}

export type RecurrencePlanError =
  /** 발생일을 모른다(새로 정하는데 날짜를 말하지 않았다) */
  | 'dayRequired'
  /** 자동 기록을 켜려면 예상 금액이 있어야 한다 */
  | 'autoRecordNeedsAmount'
  /** 짝꿍을 작성자로 정했는데 짝꿍이 없다 */
  | 'noPartner';

/**
 * 지금의 정기 발생(없으면 null)에 대화로 말한 값을 얹는다. 말하지 않은 값은 지금 값, 없으면 기본값
 * (매월, 당일 알림, 자동 기록 꺼짐)을 쓴다. 격월 이상인데 기준 달이 없으면 이번 달로 둔다(설정 화면과 같다).
 */
export function planRecurrence(
  current: RecurringSchedule | null | undefined,
  changes: RecurrenceChanges,
  context: { thisMonth: string; uid: string; partnerUid: string | null }
): { ok: true; schedule: RecurringSchedule } | { ok: false; error: RecurrencePlanError } {
  const base = current ?? null;

  let kind: RecurringSchedule['kind'] = base?.kind ?? 'dayOfMonth';
  let dayOfMonth = base?.kind === 'dayOfMonth' ? base.dayOfMonth : undefined;
  let week: number | undefined = base?.kind === 'nthWeekday' ? base.week : undefined;
  let weekday = base?.kind === 'nthWeekday' ? base.weekday : undefined;
  if (changes.dayOfMonth !== null) {
    kind = 'dayOfMonth';
    dayOfMonth = changes.dayOfMonth;
    week = undefined;
    weekday = undefined;
  } else if (changes.week !== null || changes.weekday !== null) {
    if (kind !== 'nthWeekday') {
      week = undefined;
      weekday = undefined;
    }
    kind = 'nthWeekday';
    dayOfMonth = undefined;
    week = changes.week ?? week;
    weekday = changes.weekday ?? weekday;
  }
  const hasDay = kind === 'dayOfMonth' ? dayOfMonth != null : week != null && weekday != null;
  if (!hasDay) return { ok: false, error: 'dayRequired' };

  const expectedAmount = changes.expectedAmount ?? base?.expectedAmount ?? null;
  const intervalMonths = changes.intervalMonths ?? base?.intervalMonths ?? 1;
  const anchorMonth =
    intervalMonths > 1
      ? (changes.anchorMonth ?? base?.anchorMonth ?? context.thisMonth)
      : undefined;
  const leadDays = changes.leadDays ?? base?.leadDays;

  const autoRecord = changes.autoRecord ?? base?.autoRecord ?? false;
  let payerUid: string | null = null;
  if (autoRecord) {
    if (expectedAmount === null || expectedAmount <= 0) {
      return { ok: false, error: 'autoRecordNeedsAmount' };
    }
    if (changes.payer === 'partner') {
      if (!context.partnerUid) return { ok: false, error: 'noPartner' };
      payerUid = context.partnerUid;
    } else if (changes.payer === 'me') {
      payerUid = context.uid;
    } else {
      // 말하지 않았으면 지금 작성자, 없으면 말한 사람(설정 화면에서 켠 사람과 같다)
      payerUid = base?.payerUid ?? context.uid;
    }
  }

  const value: RecurrenceFormValue = {
    enabled: true,
    kind,
    dayOfMonth,
    week,
    weekday,
    leadDays,
    expectedAmount,
    intervalMonths,
    anchorMonth,
    autoRecord,
    payerUid,
  };
  return { ok: true, schedule: buildRecurrencePayload(value)! };
}

/** 정기 발생을 끈다: 설정 화면의 스위치처럼 발생일 등은 두고 enabled만 끈다 */
export function disableRecurrence(current: RecurringSchedule): RecurringSchedule {
  return { ...current, enabled: false };
}

const COMPARED_FIELDS = [
  'enabled',
  'kind',
  'dayOfMonth',
  'week',
  'weekday',
  'leadDays',
  'expectedAmount',
  'intervalMonths',
  'anchorMonth',
  'autoRecord',
  'payerUid',
] as const;

/** 두 정기 발생이 실제로 같은지(없는 값과 기본값은 같게 본다) */
export function isSameRecurrence(
  a: RecurringSchedule | null | undefined,
  b: RecurringSchedule | null | undefined
): boolean {
  if (!a || !b) return !a && !b;
  const normalize = (s: RecurringSchedule) => ({
    ...s,
    leadDays: s.leadDays ?? 0,
    expectedAmount: s.expectedAmount ?? null,
    intervalMonths: s.intervalMonths ?? 1,
    anchorMonth: (s.intervalMonths ?? 1) > 1 ? s.anchorMonth : undefined,
    autoRecord: s.autoRecord ?? false,
    payerUid: s.autoRecord ? (s.payerUid ?? null) : null,
    dayOfMonth: s.kind === 'dayOfMonth' ? s.dayOfMonth : undefined,
    week: s.kind === 'nthWeekday' ? s.week : undefined,
    weekday: s.kind === 'nthWeekday' ? s.weekday : undefined,
  });
  const na = normalize(a);
  const nb = normalize(b);
  return COMPARED_FIELDS.every((field) => na[field] === nb[field]);
}

/** 저장으로 정기 발생이 켜지거나 꺼지거나 달라졌는지. 전후 모두 꺼져 있으면 바뀐 것이 아니다. */
export function hasRecurrenceChange(
  before: RecurringSchedule | null | undefined,
  after: RecurringSchedule | null | undefined
): boolean {
  if (!before?.enabled && !after?.enabled) return false;
  return !isSameRecurrence(before, after);
}
