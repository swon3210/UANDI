import dayjs from 'dayjs';
import type { CashbookEntry } from '@/types';
import type { PredictionPromptView } from '@/components/cashbook/PredictionPromptBox';

/** 내역 달력 보기의 날짜 칸 하나. 명세: docs/pages/inner/cashbook-calendar.md */
export type CalendarDay = {
  /** 'YYYY-MM-DD' */
  key: string;
  date: Date;
  income: number;
  /** 저축·투자를 뺀 지출 */
  expense: number;
  /** 모은 돈(저축·투자) — docs/pages/inner/cashbook-saving.md */
  saving: number;
  entries: CashbookEntry[];
  /** 예정된 수입/지출(미확정 예측 + 정기 발생). 합계에는 넣지 않는다. */
  promptViews: PredictionPromptView[];
};

const KEY_FORMAT = 'YYYY-MM-DD';

export function calendarDayKey(date: Date): string {
  return dayjs(date).format(KEY_FORMAT);
}

/**
 * start~end(양 끝 포함)의 모든 날짜를 칸으로 만들고, 내역과 예정 프롬프트를 날짜별로 묶는다.
 * 합산은 useMonthlySummary 와 같은 방식(entry.amount)이다.
 * isSaving 이 true 인 내역은 지출이 아니라 모은 돈으로 더한다.
 * 달의 1일~말일뿐 아니라 임의의 구간(예: 월급일 기준 25일~다음 달 24일)도 받을 수 있다.
 */
export function buildCalendarDays(
  start: Date,
  end: Date,
  entries: CashbookEntry[],
  promptsByDate: ReadonlyMap<string, PredictionPromptView[]>,
  isSaving: (entry: CashbookEntry) => boolean = () => false
): CalendarDay[] {
  const byKey = new Map<string, CalendarDay>();
  const days: CalendarDay[] = [];
  const last = dayjs(end).startOf('day');
  for (let d = dayjs(start).startOf('day'); !d.isAfter(last); d = d.add(1, 'day')) {
    const key = d.format(KEY_FORMAT);
    const day: CalendarDay = {
      key,
      date: d.toDate(),
      income: 0,
      expense: 0,
      saving: 0,
      entries: [],
      promptViews: promptsByDate.get(key) ?? [],
    };
    byKey.set(key, day);
    days.push(day);
  }

  for (const entry of entries) {
    const day = byKey.get(calendarDayKey(entry.date.toDate()));
    if (!day) continue;
    day.entries.push(entry);
    if (entry.type === 'income') day.income += entry.amount;
    else if (isSaving(entry)) day.saving += entry.amount;
    else day.expense += entry.amount;
  }
  return days;
}

/** 일요일 시작 7열 격자로 자른다. 구간 앞뒤의 빈 칸은 null. */
export function toCalendarWeeks<T extends { date: Date }>(days: T[]): (T | null)[][] {
  if (days.length === 0) return [];
  const cells: (T | null)[] = [...Array<null>(days[0].date.getDay()).fill(null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (T | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/**
 * 처음 선택할 날: 구간에 오늘이 있으면 오늘, 없으면 내역이 있는 가장 늦은 날, 그것도 없으면 선택 없음.
 */
export function defaultSelectedDayKey(days: CalendarDay[], todayKey: string): string | null {
  if (days.some((d) => d.key === todayKey)) return todayKey;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    if (days[i].entries.length > 0) return days[i].key;
  }
  return null;
}
