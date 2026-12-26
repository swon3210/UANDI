import dayjs, { type Dayjs } from 'dayjs';

// 현금흐름 — 앞으로의 돈. 순수 계산 (Firebase 비의존: Date·숫자만).
// 명세: docs/pages/inner/cashbook-forecast.md 「계산」
// 화면 훅(useForecast)과 말랑이 서버 읽기가 같은 함수를 쓴다.

/** 예측 기간(개월). 오늘부터 N개월 뒤의 하루 전까지. */
export const FORECAST_HORIZON_MONTHS = 12;
/** 날짜를 고르지 않았을 때 보여 주는 날(오늘 + N개월의 하루 전)까지의 개월 수 */
export const FORECAST_DEFAULT_MONTHS = 3;
/** 기준점이 이 일수보다 오래되면 다시 맞추라고 안내한다. */
export const STALE_ANCHOR_DAYS = 60;

export type ForecastSource = 'recurrence' | 'plan' | 'entry';
export type ForecastMode = 'balance' | 'delta';
export type VariableBasis = 'budget' | 'average' | 'none';

type MoneyType = 'income' | 'expense';

export type ForecastInputEntry = {
  id: string;
  type: MoneyType;
  amount: number;
  category: string;
  description: string;
  date: Date;
};

/** status === 'predicted'인 계획. description = 계획 이름. */
export type ForecastInputPlan = ForecastInputEntry;

/** buildRecurrenceOccurrences 결과(게이트 미적용). */
export type ForecastInputOccurrence = {
  categoryId: string;
  categoryName: string;
  type: MoneyType;
  amount: number;
  date: Date;
  /** 정기 발생 표기(예: "매월 25일") */
  note: string;
};

export type ForecastAnchor = { amount: number; date: Date };

export type ForecastVariableInput = {
  /** 'YYYY-MM' → 그 달 변동 지출 예상 */
  byMonth: Record<string, number>;
  basis: VariableBasis;
  /** 이번 달 1일 ~ 오늘의 변동 카테고리 지출 합 */
  spentThisMonth: number;
  /** 최근 3개월 월평균. 이번 달 몫을 다 썼을 때 남은 날에 쓴다. 모르면 생략 */
  monthlyAverage?: number;
};

export type ForecastInput = {
  today: Date;
  anchor: ForecastAnchor | null;
  /** 이번 달 1일과 (기준일+1) 중 이른 날 ~ 기간 끝의 실제 내역 */
  entries: ForecastInputEntry[];
  plans: ForecastInputPlan[];
  occurrences: ForecastInputOccurrence[];
  variable: ForecastVariableInput;
  horizonMonths?: number;
};

export type ForecastItem = {
  id: string;
  source: ForecastSource;
  type: MoneyType;
  amount: number;
  /** 목록에 보이는 이름: 정기=카테고리, 계획=계획 이름, 기록=설명(없으면 카테고리) */
  label: string;
  category: string;
  /** 보조 줄: 정기=발생 표기, 계획·기록=카테고리 */
  note: string;
  date: Date;
};

export type ForecastDay = {
  key: string;
  date: Date;
  inflow: number;
  outflow: number;
  variable: number;
  balance: number;
  items: ForecastItem[];
};

export type ForecastMonth = {
  key: string;
  /** 기간 안에서 이 달의 첫날·마지막 날 */
  start: Date;
  end: Date;
  /** 'start' = 오늘부터 시작한 이번 달, 'end' = 기간 끝에서 잘린 달 */
  partial: 'start' | 'end' | null;
  inflow: number;
  outflow: number;
  variable: number;
  /** 이 달 변동 지출의 근거. 이번 달 몫을 다 썼으면 이번 달만 'average'일 수 있다 */
  variableBasis: VariableBasis;
  endBalance: number;
};

export type Forecast = {
  mode: ForecastMode;
  /** 잔액 모드: 기준점 + 기준일 다음 날 ~ 오늘의 실제 내역. 순변화 모드: 0 */
  todayBalance: number;
  anchorDate: Date | null;
  anchorAgeDays: number | null;
  isStale: boolean;
  days: ForecastDay[];
  months: ForecastMonth[];
  /** 다가오는 돈 — 날짜 순 */
  items: ForecastItem[];
  variableBasis: VariableBasis;
};

/** 고른 날에서 본 예측 — 화면·말랑이가 보여 주는 숫자는 모두 여기서 나온다. */
export type ForecastView = {
  /** 고른 날 'YYYY-MM-DD' */
  key: string;
  date: Date;
  balance: number;
  /** 기본 날짜보다 뒤 — 어림 안내를 붙인다 */
  isFar: boolean;
  /** 오늘 ~ 고른 날의 합 */
  inflow: number;
  outflow: number;
  variable: number;
  /** 보는 기간의 마지막 날: 기본 날짜와 고른 날 중 늦은 날 */
  until: Date;
  /** 보는 기간에서 잔액이 가장 낮은 날 */
  lowest: { date: Date; balance: number };
  /** 다가오는 돈에 보일 항목 — 정기 발생은 보는 기간까지, 계획·기록은 전부 */
  items: ForecastItem[];
};

const DAY_KEY = 'YYYY-MM-DD';
const MONTH_KEY = 'YYYY-MM';

/** `${categoryName}|YYYY-MM` — 같은 달·같은 카테고리 중복 판정(G1/G2). */
function categoryMonthKey(category: string, date: Date | Dayjs): string {
  return `${category}|${dayjs(date).format(MONTH_KEY)}`;
}

function signed(type: MoneyType, amount: number): number {
  return type === 'income' ? amount : -amount;
}

/** 기간: 오늘 00:00 ~ (오늘 + N개월)의 하루 전. */
export function forecastRange(today: Date, horizonMonths = FORECAST_HORIZON_MONTHS) {
  const start = dayjs(today).startOf('day');
  const last = start.add(horizonMonths, 'month').subtract(1, 'day');
  return { start, last };
}

/**
 * 총액을 날짜 수만큼 원 단위 정수로 나눈다. 하루 몫은 내림, 나머지는 마지막 날에 더한다.
 * 합이 항상 total과 같다.
 */
export function splitEvenly(total: number, days: number): number[] {
  if (days <= 0 || total <= 0) return Array.from({ length: Math.max(days, 0) }, () => 0);
  const each = Math.floor(total / days);
  const out = Array.from({ length: days }, () => each);
  out[days - 1] += total - each * days;
  return out;
}

/** 이번 달 변동 지출 몫에서 남은 금액. 다 썼으면 0 이하. */
export function remainingVariable(
  today: Date,
  variable: Pick<ForecastVariableInput, 'byMonth' | 'spentThisMonth'>
): number {
  const monthTotal = Math.max(0, Math.round(variable.byMonth[dayjs(today).format(MONTH_KEY)] ?? 0));
  return monthTotal - Math.max(0, variable.spentThisMonth);
}

/**
 * 이번 달 몫을 이미 다 썼으면 말일까지 최근 월평균 속도로 쓴다고 본다(한 푼도 안 쓴다고 보면
 * 가까운 날의 잔액이 실제보다 넉넉해진다). 해당하지 않거나 평균을 모르면 null.
 */
function overspentEstimate(start: Dayjs, variable: ForecastVariableInput): number | null {
  if (variable.basis === 'none' || !variable.monthlyAverage) return null;
  if (remainingVariable(start.toDate(), variable) > 0) return null;
  const daysInMonth = start.daysInMonth();
  if (start.date() === daysInMonth) return null; // 말일이면 남은 날이 없다
  return Math.round((variable.monthlyAverage * (daysInMonth - start.date())) / daysInMonth);
}

/** 'YYYY-MM-DD' → 그날 변동 지출. */
function buildVariableByDay(
  start: Dayjs,
  last: Dayjs,
  variable: ForecastVariableInput
): Map<string, number> {
  const out = new Map<string, number>();
  let cursor = start.startOf('month');
  while (!cursor.isAfter(last, 'month')) {
    const monthKey = cursor.format(MONTH_KEY);
    const monthTotal = Math.max(0, Math.round(variable.byMonth[monthKey] ?? 0));
    const monthStart = cursor;
    const monthEnd = cursor.endOf('month').startOf('day');
    cursor = cursor.add(1, 'month');

    if (monthStart.isSame(start, 'month')) {
      // 이번 달: 남은 예산을 내일 ~ 말일에 나눈다(오늘 쓴 돈은 실제 내역으로 들어간다).
      const remaining =
        overspentEstimate(start, variable) ??
        Math.max(0, remainingVariable(start.toDate(), variable));
      const from = start.add(1, 'day');
      const to = monthEnd.isAfter(last) ? last : monthEnd;
      const n = to.diff(from, 'day') + 1;
      if (n <= 0) continue;
      splitEvenly(remaining, n).forEach((v, i) => {
        out.set(from.add(i, 'day').format(DAY_KEY), v);
      });
      continue;
    }
    if (monthTotal <= 0) continue;

    // 다음 달부터: 그 달 예산을 그 달 날짜 수로 나눠 매일 뺀다. 기간 끝 달은 기간 안의 날만큼만.
    const daysInMonth = monthStart.daysInMonth();
    const to = monthEnd.isAfter(last) ? last : monthEnd;
    const n = to.diff(monthStart, 'day') + 1;
    const portion = n === daysInMonth ? monthTotal : Math.floor((monthTotal * n) / daysInMonth);
    splitEvenly(portion, n).forEach((v, i) => {
      out.set(monthStart.add(i, 'day').format(DAY_KEY), v);
    });
  }
  return out;
}

export function buildForecast(input: ForecastInput): Forecast {
  const horizonMonths = input.horizonMonths ?? FORECAST_HORIZON_MONTHS;
  const { start, last } = forecastRange(input.today, horizonMonths);
  const anchor = input.anchor;
  const anchorDay = anchor ? dayjs(anchor.date).startOf('day') : null;

  // ── 오늘 예상 잔액 ──
  let todayBalance = 0;
  if (anchor && anchorDay) {
    todayBalance = anchor.amount;
    for (const e of input.entries) {
      const d = dayjs(e.date);
      if (d.isAfter(anchorDay, 'day') && !d.isAfter(start, 'day')) {
        todayBalance += signed(e.type, e.amount);
      }
    }
  }

  const inRange = (d: Dayjs) => !d.isBefore(start, 'day') && !d.isAfter(last, 'day');

  // ── 날짜별 항목 ──
  const items: ForecastItem[] = [];

  for (const e of input.entries) {
    const d = dayjs(e.date);
    if (!d.isAfter(start, 'day') || !inRange(d)) continue; // 오늘 이하는 오늘 잔액에 이미 있다
    items.push({
      id: e.id,
      source: 'entry',
      type: e.type,
      amount: e.amount,
      label: e.description.trim() || e.category,
      category: e.category,
      note: e.category,
      date: e.date,
    });
  }

  const planMonthKeys = new Set<string>();
  for (const p of input.plans) {
    const d = dayjs(p.date);
    planMonthKeys.add(categoryMonthKey(p.category, d));
    if (!inRange(d)) continue;
    items.push({
      id: p.id,
      source: 'plan',
      type: p.type,
      amount: p.amount,
      label: p.description.trim() || p.category,
      category: p.category,
      note: p.category,
      date: p.date,
    });
  }

  // G1: 같은 달·같은 카테고리 실제 내역 / G2: 같은 달·같은 카테고리 계획 → 그 달 정기 발생 제외
  const actualMonthKeys = new Set<string>();
  for (const e of input.entries) actualMonthKeys.add(categoryMonthKey(e.category, e.date));
  for (const o of input.occurrences) {
    const d = dayjs(o.date);
    if (!inRange(d)) continue;
    const key = categoryMonthKey(o.categoryName, d);
    if (actualMonthKeys.has(key) || planMonthKeys.has(key)) continue;
    items.push({
      id: `recurrence-${o.categoryId}-${d.format(DAY_KEY)}`,
      source: 'recurrence',
      type: o.type,
      amount: o.amount,
      label: o.categoryName,
      category: o.categoryName,
      note: o.note,
      date: o.date,
    });
  }

  items.sort((a, b) => a.date.getTime() - b.date.getTime());

  const itemsByDay = new Map<string, ForecastItem[]>();
  for (const it of items) {
    const key = dayjs(it.date).format(DAY_KEY);
    const list = itemsByDay.get(key) ?? [];
    list.push(it);
    itemsByDay.set(key, list);
  }

  const variableByDay = buildVariableByDay(start, last, input.variable);

  // ── 일별 잔액 ──
  const days: ForecastDay[] = [];
  let running = todayBalance;
  for (let d = start; !d.isAfter(last, 'day'); d = d.add(1, 'day')) {
    const key = d.format(DAY_KEY);
    const dayItems = itemsByDay.get(key) ?? [];
    let inflow = 0;
    let outflow = 0;
    for (const it of dayItems) {
      if (it.type === 'income') inflow += it.amount;
      else outflow += it.amount;
    }
    const variable = variableByDay.get(key) ?? 0;
    running += inflow - outflow - variable;
    days.push({
      key,
      date: d.toDate(),
      inflow,
      outflow,
      variable,
      balance: running,
      items: dayItems,
    });
  }

  // ── 월별 ──
  const currentMonthBasis: VariableBasis =
    overspentEstimate(start, input.variable) !== null ? 'average' : input.variable.basis;
  const months: ForecastMonth[] = [];
  for (const day of days) {
    const key = dayjs(day.date).format(MONTH_KEY);
    let m = months[months.length - 1];
    if (!m || m.key !== key) {
      m = {
        key,
        start: day.date,
        end: day.date,
        partial: null,
        inflow: 0,
        outflow: 0,
        variable: 0,
        variableBasis: months.length === 0 ? currentMonthBasis : input.variable.basis,
        endBalance: day.balance,
      };
      months.push(m);
    }
    m.end = day.date;
    m.inflow += day.inflow;
    m.outflow += day.outflow;
    m.variable += day.variable;
    m.endBalance = day.balance;
  }
  for (const m of months) {
    const s = dayjs(m.start);
    const e = dayjs(m.end);
    if (s.date() !== 1) m.partial = 'start';
    else if (!e.isSame(e.endOf('month'), 'day')) m.partial = 'end';
  }

  const anchorAgeDays = anchorDay ? start.diff(anchorDay, 'day') : null;

  return {
    mode: anchor ? 'balance' : 'delta',
    todayBalance,
    anchorDate: anchorDay ? anchorDay.toDate() : null,
    anchorAgeDays,
    isStale: anchorAgeDays !== null && anchorAgeDays > STALE_ANCHOR_DAYS,
    days,
    months,
    items,
    variableBasis: input.variable.basis,
  };
}

/** 날짜를 고르지 않았을 때의 날 'YYYY-MM-DD' — 오늘 + 3개월의 하루 전 */
export function defaultForecastKey(today: Date): string {
  return forecastRange(today, FORECAST_DEFAULT_MONTHS).last.format(DAY_KEY);
}

/**
 * 고른 날에서 예측을 본다. selected가 없거나 기간 밖이면 기본 날짜로 본다.
 * 최저점과 정기 발생 목록은 기본 날짜보다 가까운 날을 골라도 기본 날짜까지 본다 —
 * "그 뒤에 더 빠듯한 날이 있다"를 숨기지 않기 위해서다.
 */
export function viewForecast(forecast: Forecast, selected?: string | null): ForecastView {
  const { days } = forecast;
  const indexOf = (key: string) => days.findIndex((d) => d.key === key);
  const foundDefault = indexOf(defaultForecastKey(days[0].date));
  const defaultIndex = foundDefault >= 0 ? foundDefault : days.length - 1;
  const picked = selected ? indexOf(selected) : -1;
  const index = picked >= 0 ? picked : defaultIndex;
  const untilIndex = Math.max(index, defaultIndex);

  let inflow = 0;
  let outflow = 0;
  let variable = 0;
  for (const day of days.slice(0, index + 1)) {
    inflow += day.inflow;
    outflow += day.outflow;
    variable += day.variable;
  }

  let lowest = days[0];
  for (const day of days.slice(0, untilIndex + 1)) {
    if (day.balance < lowest.balance) lowest = day;
  }

  const day = days[index];
  const until = days[untilIndex].date;
  return {
    key: day.key,
    date: day.date,
    balance: day.balance,
    isFar: index > defaultIndex,
    inflow,
    outflow,
    variable,
    until,
    lowest: { date: lowest.date, balance: lowest.balance },
    items: forecast.items.filter(
      (it) => it.source !== 'recurrence' || !dayjs(it.date).isAfter(until, 'day')
    ),
  };
}

export type ForecastShortcut = {
  kind: 'monthEnd' | 'payday' | 'default';
  /** 'YYYY-MM-DD' */
  key: string;
  /** payday: 정기 수입 카테고리 이름 */
  name?: string;
};

/**
 * 날짜 시트의 바로가기: 이번 달 말 · 다음 정기 수입 전날 · 3개월 뒤.
 * 정기 수입은 기본 기간에서 금액이 가장 큰 카테고리를 고른다(이자 같은 작은 수입에 끌려가지 않게).
 */
export function forecastShortcuts(forecast: Forecast): ForecastShortcut[] {
  const today = dayjs(forecast.days[0].date);
  const defaultKey = defaultForecastKey(today.toDate());
  const out: ForecastShortcut[] = [];

  const monthEnd = today.endOf('month').startOf('day');
  if (monthEnd.isAfter(today, 'day')) {
    out.push({ kind: 'monthEnd', key: monthEnd.format(DAY_KEY) });
  }

  // 전날이 오늘보다 뒤인 발생만 — 전날이 오늘이면 고를 까닭이 없다
  let payday: ForecastItem | null = null;
  for (const it of forecast.items) {
    if (it.source !== 'recurrence' || it.type !== 'income') continue;
    const dayBefore = dayjs(it.date).subtract(1, 'day');
    if (!dayBefore.isAfter(today, 'day') || dayBefore.format(DAY_KEY) > defaultKey) continue;
    if (!payday || it.amount > payday.amount) payday = it; // 날짜 순이라 같은 금액이면 이른 발생이 남는다
  }
  if (payday) {
    out.push({
      kind: 'payday',
      key: dayjs(payday.date).subtract(1, 'day').format(DAY_KEY),
      name: payday.category,
    });
  }

  out.push({ kind: 'default', key: defaultKey });
  return out;
}

/** 설정 문서의 기준점 필드(Timestamp 대신 Date로 받는다 — 호출 측이 toDate()). */
export type AnchorSettingsLike = {
  balanceAnchor?: { amount: number; date: Date } | null;
  initialCash?: number;
  initialDate?: Date | null;
};

/**
 * 설정 → 기준점. `balanceAnchor`가 없으면 레거시(시작 잔액·기준 날짜)를 변환한다:
 * 예전 정의는 "기준 날짜 **시작** 시점의 현금" = 하루 전 끝의 잔액.
 */
export function resolveBalanceAnchor(
  settings: AnchorSettingsLike | null | undefined
): ForecastAnchor | null {
  if (!settings) return null;
  if (settings.balanceAnchor) {
    return {
      amount: settings.balanceAnchor.amount,
      date: dayjs(settings.balanceAnchor.date).startOf('day').toDate(),
    };
  }
  if (settings.initialDate) {
    return {
      amount: settings.initialCash ?? 0,
      date: dayjs(settings.initialDate).startOf('day').subtract(1, 'day').toDate(),
    };
  }
  return null;
}

/** 내역 조회 시작일: 이번 달 1일과 (기준일 + 1일) 중 이른 날. */
export function forecastEntriesFrom(today: Date, anchor: ForecastAnchor | null): Date {
  const monthStart = dayjs(today).startOf('month');
  if (!anchor) return monthStart.toDate();
  const afterAnchor = dayjs(anchor.date).startOf('day').add(1, 'day');
  return (afterAnchor.isBefore(monthStart) ? afterAnchor : monthStart).toDate();
}

export type VariableBudgetPlan = {
  year: number;
  items: { categoryId: string; group: string; monthlyAmounts: number[] }[];
};

/**
 * 변동 지출 월 예상(예산 근거). 기간이 걸치는 달마다 변동 카테고리 예산 합.
 * 그 해 플랜이 없으면 가장 최근 플랜의 같은 달 값을 쓴다.
 * @param variableCategoryIds 지출 카테고리 중 정기 발생이 예측에 포함되지 않는 것
 */
export function variableBudgetByMonth(
  today: Date,
  plans: VariableBudgetPlan[],
  variableCategoryIds: Set<string>,
  horizonMonths = FORECAST_HORIZON_MONTHS
): Record<string, number> {
  const out: Record<string, number> = {};
  if (plans.length === 0) return out;
  const sorted = [...plans].sort((a, b) => b.year - a.year);
  const { start, last } = forecastRange(today, horizonMonths);
  for (let m = start.startOf('month'); !m.isAfter(last, 'month'); m = m.add(1, 'month')) {
    const plan = sorted.find((p) => p.year === m.year()) ?? sorted[0];
    let sum = 0;
    for (const item of plan.items) {
      if (item.group !== 'expense' || !variableCategoryIds.has(item.categoryId)) continue;
      sum += item.monthlyAmounts[m.month()] ?? 0;
    }
    out[m.format(MONTH_KEY)] = sum;
  }
  return out;
}

/** 변동 지출 월 예상(평균 근거) — 같은 금액을 기간의 모든 달에. */
export function variableAverageByMonth(
  today: Date,
  monthlyAverage: number,
  horizonMonths = FORECAST_HORIZON_MONTHS
): Record<string, number> {
  const out: Record<string, number> = {};
  if (monthlyAverage <= 0) return out;
  const { start, last } = forecastRange(today, horizonMonths);
  for (let m = start.startOf('month'); !m.isAfter(last, 'month'); m = m.add(1, 'month')) {
    out[m.format(MONTH_KEY)] = Math.round(monthlyAverage);
  }
  return out;
}
