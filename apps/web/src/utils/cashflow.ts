import dayjs, { type Dayjs } from 'dayjs';
import {
  occurrenceDateInMonth,
  formatRecurrence,
  type RecurrenceLabels,
} from '@uandi/cashbook-core/utils/recurrence';
import type { CashbookCategory } from '@/types';

// 정기 발생(카테고리 recurrence) → 기간 내 발생 인스턴스. 순수 계산(firebase 비의존).
// 현금흐름 예측(utils/forecast.ts)과 내역 화면의 예정 프롬프트(useRecurrencePrompts)가 같이 쓴다.

/** `${categoryName}|${YYYY-MM}` — 같은 달·같은 카테고리 중복(이중계산) 판정 키. */
export function recurrenceMonthKey(categoryName: string, date: Date): string {
  return `${categoryName}|${dayjs(date).format('YYYY-MM')}`;
}

/** recurrence가 설정된 고정 카테고리의 호라이즌 내 발생 인스턴스(게이트 미적용). 경계·거래 공통 입력. */
export type RecurrenceOccurrence = {
  categoryId: string;
  categoryName: string;
  type: 'income' | 'expense';
  amount: number;
  date: Date;
  /** 발생 근거 라벨(formatRecurrence, 예: "격월 25일"). 예측 행에 표시. */
  note: string;
};

/**
 * recurrence가 설정된 고정 지출/수입 카테고리 → 호라이즌 내 발생 인스턴스.
 * docs/pages/inner/cashflow-recurrence-integration.md 참고.
 * - 포함 조건: `recurrence.enabled` && `expectedAmount > 0` && group ∈ {income, expense}.
 * - 발생일은 `occurrenceDateInMonth`(알림 cron과 동일 primitive)로 계산 → 판정 일치.
 * - 이중계산 게이트(G1/G2)는 적용하지 않는다. 경계(체크포인트)는 항상 만들고, 거래 합성에서만
 *   `recurrenceTransactions`로 걸러낸다(실거래가 있는 달은 그 카드에 실거래가 들어가면 된다).
 */
export function buildRecurrenceOccurrences(
  categories: Pick<CashbookCategory, 'id' | 'name' | 'group' | 'recurrence'>[],
  opts: { from: Dayjs; months: number },
  /** 발생 근거 라벨 로케일(useRecurrenceLabels). 생략하면 한국어 */
  labels?: RecurrenceLabels
): RecurrenceOccurrence[] {
  const start = opts.from.startOf('day');
  const end = start.add(opts.months, 'month').endOf('day');
  const out: RecurrenceOccurrence[] = [];

  for (const cat of categories) {
    const r = cat.recurrence;
    if (!r || !r.enabled) continue;
    if (cat.group !== 'income' && cat.group !== 'expense') continue;
    const amount = r.expectedAmount;
    if (amount == null || amount <= 0) continue;

    // 호라이즌이 걸치는 각 달의 발생일을 계산(buildPaydayInstances와 동일한 월 커서 패턴).
    let monthCursor = start.startOf('month');
    while (monthCursor.isBefore(end) || monthCursor.isSame(end, 'month')) {
      const occ = occurrenceDateInMonth(r, monthCursor);
      monthCursor = monthCursor.add(1, 'month');
      if (!occ) continue;

      const inRange = (occ.isSame(start, 'day') || occ.isAfter(start)) && occ.isBefore(end);
      if (!inRange) continue;

      out.push({
        categoryId: cat.id,
        categoryName: cat.name,
        type: cat.group, // 'income' | 'expense'
        amount,
        date: occ.toDate(),
        note: formatRecurrence(r, labels),
      });
    }
  }

  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}
