import dayjs from 'dayjs';
import { Timestamp } from 'firebase-admin/firestore';
import type { CashbookEntryType } from '@uandi/cashbook-core';
import {
  readBudgetArgs,
  readEntriesArgs,
  readForecastArgs,
  readRecurringArgs,
  readTotalsArgs,
  resolvePeriod,
  summarizeBudget,
  summarizeEntries,
  summarizeForecast,
  summarizeRecurring,
  summarizeTotals,
  isMonth,
  type ReadBudgetItem,
  type ReadCategory,
  type ReadEntry,
  type ReadFormat,
  type ReadResult,
  type ReadToolName,
} from './assistant-data-core';
import { adminDb } from './firebase-admin';
import {
  forecastEntriesFrom,
  forecastRange,
  resolveBalanceAnchor,
  type ForecastInputEntry,
  type VariableBudgetPlan,
} from '@/utils/forecast';
import {
  assembleForecast,
  forecastAverageRange,
  needsPastEntries,
  type ForecastRaw,
} from '@/utils/forecast-assemble';

/**
 * 말랑이의 데이터 읽기(서버, Admin SDK) — docs/pages/inner/cashbook-assistant.md 「데이터로 답하기」.
 *
 * 인증한 사용자의 커플(`coupleId`)만 읽는다. 모델은 커플을 고를 수 없다(인자에 없다).
 * 읽기만 한다 — 바꾸는 일은 여전히 확인 카드를 거친다.
 *
 * 내역은 날짜 범위로만 조회하고(전체 스캔 없음) 상한까지만 읽는다. 상한을 넘으면 `truncated`로 알린다.
 */

export type ReadContext = ReadFormat & {
  coupleId: string;
  /** 말하는 사람 — 내역 작성자(createdBy)가 이 사람이면 me, 아니면 같은 커플의 상대(partner) */
  uid: string;
  /** 기기 로컬 날짜 (YYYY-MM-DD) */
  today: string;
  /** 기기 시간대의 UTC 차이(분) — 날짜 경계를 기기 기준으로 맞춘다 */
  utcOffsetMinutes: number;
};

/** 시간대를 모르면 한국 시간으로 본다(대부분의 사용자) */
export const DEFAULT_UTC_OFFSET_MINUTES = 540;

const TOTALS_ENTRY_CAP = 5000;
const ENTRIES_ENTRY_CAP = 1000;
const BUDGET_ENTRY_CAP = 3000;

/** 기기 시간대의 그 날 0시 */
function localDayStart(date: string, offsetMinutes: number): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - offsetMinutes * 60_000);
}

function toLocalDate(timestamp: Timestamp, offsetMinutes: number): string {
  return new Date(timestamp.toMillis() + offsetMinutes * 60_000).toISOString().slice(0, 10);
}

/** 기간(양 끝 포함)의 내역을 최신순으로 `cap`건까지 */
async function loadEntries(
  context: ReadContext,
  period: { start: string; end: string },
  cap: number
): Promise<{ entries: ReadEntry[]; truncated: boolean }> {
  const nextDay = dayjs(period.end).add(1, 'day').format('YYYY-MM-DD');
  const snap = await adminDb()
    .collection(`couples/${context.coupleId}/cashbookEntries`)
    .where('date', '>=', Timestamp.fromDate(localDayStart(period.start, context.utcOffsetMinutes)))
    .where('date', '<', Timestamp.fromDate(localDayStart(nextDay, context.utcOffsetMinutes)))
    .orderBy('date', 'desc')
    .limit(cap + 1)
    .get();
  const entries = snap.docs.slice(0, cap).flatMap((doc): ReadEntry[] => {
    const data = doc.data();
    if (!(data.date instanceof Timestamp) || typeof data.amount !== 'number') return [];
    return [
      {
        date: toLocalDate(data.date, context.utcOffsetMinutes),
        type: (data.type === 'income' ? 'income' : 'expense') as CashbookEntryType,
        category: typeof data.category === 'string' ? data.category : '',
        amount: data.amount,
        description: typeof data.description === 'string' ? data.description : '',
        author: data.createdBy === context.uid ? 'me' : 'partner',
      },
    ];
  });
  return { entries, truncated: snap.size > cap };
}

/** 카테고리(설정 데이터라 수가 적다 — 화면도 전부 읽는다) */
async function loadCategories(context: ReadContext): Promise<ReadCategory[]> {
  const snap = await adminDb().collection(`couples/${context.coupleId}/cashbookCategories`).get();
  return snap.docs
    .map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: String(data.name ?? ''),
        group: data.group === 'income' ? 'income' : 'expense',
        subGroup: data.subGroup,
        parentCategoryId: data.parentCategoryId ?? null,
        recurrence: data.recurrence ?? null,
        sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ sortOrder: _sortOrder, ...category }) => category as ReadCategory);
}

/** 그 해 연간 계획의 예산 항목 */
async function loadBudgetItems(context: ReadContext, year: number): Promise<ReadBudgetItem[]> {
  const plans = await adminDb()
    .collection(`couples/${context.coupleId}/annualPlans`)
    .where('year', '==', year)
    .limit(1)
    .get();
  if (plans.empty) return [];
  const items = await plans.docs[0].ref.collection('items').get();
  return items.docs.map((doc) => {
    const data = doc.data();
    return {
      categoryId: String(data.categoryId ?? ''),
      group: typeof data.group === 'string' ? data.group : undefined,
      monthlyAmounts: Array.isArray(data.monthlyAmounts) ? data.monthlyAmounts.map(Number) : [],
    };
  });
}

const FORECAST_ENTRY_CAP = 3000;

/** 기기 날짜(YYYY-MM-DD) → 그 날 0시를 가리키는 Date. 예측 계산(dayjs)이 같은 시간대에서 날짜를 센다 */
const dayOf = (date: string) => dayjs(date).toDate();

/** 기간(양 끝 포함, 기기 날짜)의 내역 → 예측 입력 */
async function loadForecastEntries(
  context: ReadContext,
  start: string,
  end: string
): Promise<ForecastInputEntry[]> {
  const nextDay = dayjs(end).add(1, 'day').format('YYYY-MM-DD');
  const snap = await adminDb()
    .collection(`couples/${context.coupleId}/cashbookEntries`)
    .where('date', '>=', Timestamp.fromDate(localDayStart(start, context.utcOffsetMinutes)))
    .where('date', '<', Timestamp.fromDate(localDayStart(nextDay, context.utcOffsetMinutes)))
    .orderBy('date', 'asc')
    .limit(FORECAST_ENTRY_CAP)
    .get();
  return snap.docs.flatMap((doc): ForecastInputEntry[] => {
    const data = doc.data();
    if (!(data.date instanceof Timestamp) || typeof data.amount !== 'number') return [];
    return [
      {
        id: doc.id,
        type: data.type === 'income' ? 'income' : 'expense',
        amount: data.amount,
        category: typeof data.category === 'string' ? data.category : '',
        description: typeof data.description === 'string' ? data.description : '',
        date: dayOf(toLocalDate(data.date, context.utcOffsetMinutes)),
      },
    ];
  });
}

/**
 * 앞으로의 돈 원재료 — 화면 훅(useForecast)·말랑이 확인 카드(loadForecastRaw)와 같은 조회.
 * 날짜는 모두 기기 날짜로 바꿔 계산한다.
 */
async function loadForecastRawServer(context: ReadContext): Promise<ForecastRaw> {
  const today = dayOf(context.today);
  const { start, last } = forecastRange(today);
  const year = start.year();
  const endYear = last.year();
  const couple = adminDb().collection('couples').doc(context.coupleId);
  const localDay = (value: unknown) =>
    value instanceof Timestamp ? dayOf(toLocalDate(value, context.utcOffsetMinutes)) : null;

  const [settingsSnap, plansSnap, categories, items, endItems] = await Promise.all([
    couple.collection('meta').doc('cashflow').get(),
    couple
      .collection('cashbookPredictions')
      .where('status', '==', 'predicted')
      .where(
        'date',
        '>=',
        Timestamp.fromDate(localDayStart(context.today, context.utcOffsetMinutes))
      )
      .orderBy('date', 'asc')
      .limit(500)
      .get(),
    loadCategories(context),
    loadBudgetItems(context, year),
    endYear !== year ? loadBudgetItems(context, endYear) : Promise.resolve([]),
  ]);

  const settings = settingsSnap.data();
  const balanceAnchor = settings?.balanceAnchor;
  const anchor = resolveBalanceAnchor(
    settings
      ? {
          balanceAnchor:
            balanceAnchor &&
            typeof balanceAnchor.amount === 'number' &&
            localDay(balanceAnchor.date)
              ? { amount: balanceAnchor.amount, date: localDay(balanceAnchor.date)! }
              : null,
          initialCash: typeof settings.initialCash === 'number' ? settings.initialCash : undefined,
          initialDate: localDay(settings.initialDate),
        }
      : null
  );

  const budgetPlans: VariableBudgetPlan[] = [];
  const asPlan = (y: number, list: ReadBudgetItem[]) => ({
    year: y,
    items: list.map((i) => ({ ...i, group: i.group ?? '' })),
  });
  if (items.length > 0) budgetPlans.push(asPlan(year, items));
  if (endItems.length > 0) budgetPlans.push(asPlan(endYear, endItems));
  if (items.length === 0) {
    const prev = await loadBudgetItems(context, year - 1);
    if (prev.length > 0) budgetPlans.push(asPlan(year - 1, prev));
  }

  const fromDate = dayjs(forecastEntriesFrom(today, anchor)).format('YYYY-MM-DD');
  const entries = await loadForecastEntries(context, fromDate, last.format('YYYY-MM-DD'));
  const plans = plansSnap.docs.flatMap((doc) => {
    const data = doc.data();
    const date = localDay(data.date);
    if (!date || typeof data.amount !== 'number' || data.source === 'auto') return [];
    return [
      {
        id: doc.id,
        type: (data.type === 'income' ? 'income' : 'expense') as CashbookEntryType,
        amount: data.amount,
        category: typeof data.category === 'string' ? data.category : '',
        description: typeof data.description === 'string' ? data.description : '',
        date,
      },
    ];
  });

  const raw: ForecastRaw = {
    today,
    anchor,
    entries,
    plans,
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      group: c.group,
      recurrence: c.recurrence ?? undefined,
    })),
    budgetPlans,
    pastEntries: null,
  };
  if (needsPastEntries(raw)) {
    const range = forecastAverageRange(today);
    raw.pastEntries = await loadForecastEntries(
      context,
      dayjs(range.from).format('YYYY-MM-DD'),
      dayjs(range.to).format('YYYY-MM-DD')
    );
  }
  return raw;
}

function parseArgs(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * 읽기 도구 하나를 실행한다. 인자가 틀리면 던지지 않고 오류 결과를 돌려준다 — 모델이 고쳐 부를 수 있다.
 * 반환의 `destination`이 null이면 "자세히 보기"를 붙이지 않는다.
 */
export async function runReadTool(
  context: ReadContext,
  name: ReadToolName,
  rawArgs: string
): Promise<{
  output: Record<string, unknown>;
  destination: ReadResult['destination'] | null;
  list?: ReadResult['list'];
}> {
  const json = parseArgs(rawArgs);
  const invalid = { output: { error: 'invalidArguments' }, destination: null };
  switch (name) {
    case 'read_budget': {
      const args = readBudgetArgs.safeParse(json);
      if (!args.success) return invalid;
      const month = isMonth(args.data.month) ? args.data.month : context.today.slice(0, 7);
      const period = resolvePeriod({ month }, context.today, 'thisMonth');
      const [categories, items, { entries }] = await Promise.all([
        loadCategories(context),
        loadBudgetItems(context, Number(month.slice(0, 4))),
        loadEntries(context, period, BUDGET_ENTRY_CAP),
      ]);
      return summarizeBudget(args.data, { categories, items, entries }, context);
    }
    case 'read_totals': {
      const args = readTotalsArgs.safeParse(json);
      if (!args.success) return invalid;
      const period = resolvePeriod(args.data, context.today, 'thisMonth');
      const [categories, loaded] = await Promise.all([
        loadCategories(context),
        loadEntries(context, period, TOTALS_ENTRY_CAP),
      ]);
      return summarizeTotals(args.data, { categories, ...loaded }, context);
    }
    case 'read_entries': {
      const args = readEntriesArgs.safeParse(json);
      if (!args.success) return invalid;
      const period = resolvePeriod(args.data, context.today, 'recent');
      const [categories, loaded] = await Promise.all([
        loadCategories(context),
        loadEntries(context, period, ENTRIES_ENTRY_CAP),
      ]);
      return summarizeEntries(args.data, { categories, ...loaded }, context);
    }
    case 'read_recurring': {
      const args = readRecurringArgs.safeParse(json);
      if (!args.success) return invalid;
      return summarizeRecurring(args.data, { categories: await loadCategories(context) }, context);
    }
    case 'read_forecast': {
      const args = readForecastArgs.safeParse(json);
      if (!args.success) return invalid;
      const forecast = assembleForecast(await loadForecastRawServer(context));
      return summarizeForecast(args.data, forecast, context);
    }
  }
}
