/**
 * 미입력 리마인더 · 주간 요약 푸시의 순수 로직 (docs/pages/inner/cashbook-engagement-push.md).
 * firebase-* 를 import 하지 않는다 — functions/test/engagement-core.test.mjs 에서 그대로 돌린다.
 * "캘린더 날짜"는 recurrence-core 관례대로 UTC 자정 Date 로 표현한다.
 */
import { addDays, dateKey, seoulMidnightToUtc, seoulToday } from './recurrence-core';
import { formatPushAmount, type PushLocale } from './push-i18n';

/** 마지막 기록 후 며칠째에 리마인더를 보내는가. 마지막 단계 이후로는 침묵한다 */
export const REMINDER_STAGES = [3, 7] as const;
export type ReminderStage = (typeof REMINDER_STAGES)[number];

/**
 * 내역이 새로 생겼을 때 couples/{id}.lastRecordedOn 에 쓸 값. 쓸 필요가 없으면 null.
 * - 기준은 내역의 date 가 아니라 추가한 시각(now)의 서울 날짜
 * - 서버가 만든 정기 자동 기록(autoRecord)은 사람이 쓴 게 아니므로 무시
 * - 이미 오늘이면 null (가져오기로 수백 건이 들어와도 쓰기 1회)
 */
export function recordedOnAfterEntry(
  current: string | undefined,
  entry: { autoRecord?: unknown },
  now: Date
): string | null {
  if (entry.autoRecord != null) return null;
  const today = dateKey(seoulToday(now));
  return current === today ? null : today;
}

/** 오늘 리마인더를 받을 커플의 lastRecordedOn 값들 (단계별) */
export function reminderLookupDates(today: Date): { stage: ReminderStage; recordedOn: string }[] {
  return REMINDER_STAGES.map((stage) => ({ stage, recordedOn: dateKey(addDays(today, -stage)) }));
}

/** 주간 요약을 보내는 날인가 (일요일) */
export function isSummaryDay(today: Date): boolean {
  return today.getUTCDay() === 0;
}

/**
 * 일요일(today)이 속한 주: 월요일 00:00 ~ 다음 월요일 00:00 (Asia/Seoul) 의 실제 시각 구간.
 * weekKey 는 그 주 월요일 'YYYY-MM-DD' — lastRecordedOn 범위 조회와 멱등성 마커에 쓴다.
 */
export function summaryWeekRange(today: Date): { weekKey: string; start: Date; end: Date } {
  const monday = addDays(today, -6);
  return {
    weekKey: dateKey(monday),
    start: seoulMidnightToUtc(monday),
    end: seoulMidnightToUtc(addDays(today, 1)),
  };
}

export type WeekEntry = { type?: string; amount?: number; category?: string };

export type WeekSummary = {
  expenseTotal: number;
  expenseCount: number;
  /** 지출 합이 가장 큰 카테고리. 이름이 비어 있는 내역뿐이면 null */
  topCategory: string | null;
};

/**
 * 이번 주 지출 요약. savingCategories(구분이 저축·투자인 카테고리 이름)의 내역은 쓴 돈이 아니라 모은 돈이라 뺀다
 * (docs/pages/inner/cashbook-saving.md — 웹은 packages/cashbook-core 의 utils/saving.ts 가 같은 규칙).
 */
export function summarizeWeek(
  entries: WeekEntry[],
  savingCategories: ReadonlySet<string> = new Set()
): WeekSummary {
  let expenseTotal = 0;
  let expenseCount = 0;
  const byCategory = new Map<string, number>();

  for (const e of entries) {
    if (e.type !== 'expense' || savingCategories.has(e.category ?? '')) continue;
    const amount = typeof e.amount === 'number' && Number.isFinite(e.amount) ? e.amount : 0;
    expenseCount += 1;
    expenseTotal += amount;
    const name = (e.category ?? '').trim();
    if (name && amount > 0) byCategory.set(name, (byCategory.get(name) ?? 0) + amount);
  }

  let topCategory: string | null = null;
  let topAmount = 0;
  for (const [name, amount] of byCategory) {
    if (amount > topAmount) {
      topCategory = name;
      topAmount = amount;
    }
  }

  return { expenseTotal, expenseCount, topCategory };
}

export function buildReminderBody(stage: ReminderStage, locale: PushLocale): string {
  if (locale === 'en') {
    return stage === 3
      ? "It's been 3 days since your last entry. Jot down what you spent? ✍️"
      : 'No entries for a week. Even a few big ones keep this month in view 🌱';
  }
  return stage === 3
    ? '가계부를 3일째 쉬고 있어요. 그동안 쓴 것만 가볍게 적어볼까요? ✍️'
    : '일주일째 기록이 없어요. 큰 지출 몇 개만 적어도 이번 달 흐름이 보여요 🌱';
}

/** 주간 요약 본문. 이번 주 지출이 0건이면 보내지 않는다(null) */
export function buildSummaryBody(
  summary: WeekSummary,
  currency: string,
  locale: PushLocale
): string | null {
  if (summary.expenseCount === 0) return null;
  const total = formatPushAmount(summary.expenseTotal, currency, locale);

  if (locale === 'en') {
    const entries = summary.expenseCount === 1 ? '1 entry' : `${summary.expenseCount} entries`;
    const head = `This week: ${total} spent across ${entries}`;
    return summary.topCategory ? `${head}. Top category: ${summary.topCategory} 📊` : `${head} 📊`;
  }

  // 카테고리 이름 뒤에 조사를 붙이지 않는다(받침에 따라 예요/이에요가 갈린다).
  const head = `이번 주에 ${summary.expenseCount}건, ${total} 썼어요`;
  return summary.topCategory ? `${head}. 가장 많이 쓴 곳: ${summary.topCategory} 📊` : `${head} 📊`;
}
