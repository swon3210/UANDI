import dayjs from 'dayjs';
import { z } from 'zod';
import { isCalendarMonthStart } from '@uandi/cashbook-core';
import { getActiveMonthRule, monthCursorOf } from '@/lib/month-start';
import type { CashbookEntryType } from '@/types';

/**
 * 가계부 페이지 경로와 딥링크 쿼리의 단일 기준점.
 *
 * 화면(버튼·리다이렉트)과 말랑이(대화로 페이지 이동)가 같은 함수로 링크를 만든다.
 * 새 가계부 페이지나 쿼리 파라미터를 더하면 여기에 먼저 적고, 이동 대상이 되어야 하면
 * `cashbookDestinationSchema`에도 더한다. 트리 구조는 `.claude/rules/cashbook-navigation.md`.
 */
export const CASHBOOK_ROUTES = {
  dashboard: '/inner/cashbook',
  /** 말랑이 대화 — 가계부 + 버튼의 도착지 */
  assistant: '/inner/cashbook/assistant',
  history: '/inner/cashbook/history',
  cashflow: '/inner/cashbook/cashflow',
  analysis: '/inner/cashbook/analysis',
  import: '/inner/cashbook/import',
  settings: '/inner/cashbook/settings',
  backgroundSettings: '/inner/cashbook/settings/background',
  categories: '/inner/cashbook/categories',
  orphanCategories: '/inner/cashbook/categories/orphans',
  notifications: '/inner/cashbook/history/weekly/notifications',
  annualPlan: '/inner/cashbook/plan/annual',
  planWizard: '/inner/cashbook/plan/annual/wizard',
  planItems: '/inner/cashbook/plan/annual/items',
  planBulkEdit: '/inner/cashbook/plan/annual/bulk-edit',
  /** 가계부 밖이지만 가계부 AI 동작을 정하는 설정이라 함께 둔다 */
  aiSettings: '/settings/ai',
} as const;

const DATE_FORMAT = 'YYYY-MM-DD';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const ENTRY_TYPES: readonly CashbookEntryType[] = ['expense', 'income'];

function withQuery(path: string, query: URLSearchParams): string {
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

function isValidDate(value: string | null | undefined): value is string {
  return !!value && DATE_RE.test(value) && dayjs(value).isValid();
}

// ── 내역 (/history) ──

/**
 * 내역 페이지가 딥링크로 받는 초기 필터. 페이지는 한 번 반영한 뒤 URL에서 지운다.
 * 기간은 `month`(월 스테퍼) 또는 `range`(직접 선택) 중 하나이고, 둘 다 오면 `range`가 이긴다.
 */
export type HistoryLinkParams = {
  /** 카테고리 이름 하나(정확히 일치) */
  category?: string;
  /** 카테고리 이름 여럿 — 대시보드의 고정/변동·고른 카테고리 합계처럼 묶음으로 걸러 열 때 */
  categories?: string[];
  /** 조회할 달. month는 0-based (0 = 1월) */
  month?: { year: number; month: number };
  /** 조회 범위 (YYYY-MM-DD) */
  range?: { start: string; end: string };
  type?: CashbookEntryType;
  /** 내용(가맹점·메모)에 든 글자 — 검색어 필터 */
  keyword?: string;
  /** 이 사람이 적은 것만 (uid) — 작성자 필터 */
  creator?: string;
  /** 처음 보기(목록 | 달력). 생략하면 마지막으로 쓴 보기 (docs/pages/inner/cashbook-calendar.md) */
  view?: HistoryLinkView;
  /** 달력 보기로 열어 이 날(YYYY-MM-DD)을 선택한다. view·month·range 보다 우선. 현재 기간 뒤면 버린다 */
  date?: string;
};

export type HistoryLinkView = 'list' | 'calendar';
const HISTORY_VIEWS: readonly HistoryLinkView[] = ['list', 'calendar'];

/** 내역 페이지가 초기 필터로 읽는 쿼리 키. 읽은 뒤 URL에서 지운다. */
export const HISTORY_LINK_KEYS = [
  'category',
  'year',
  'month',
  'start',
  'end',
  'type',
  'keyword',
  'creator',
  'view',
  'date',
] as const;

export function buildHistoryHref(params: HistoryLinkParams = {}): string {
  const query = new URLSearchParams();
  // 여러 개면 `category`를 반복한다
  for (const name of new Set([params.category, ...(params.categories ?? [])])) {
    if (name) query.append('category', name);
  }
  if (params.range) {
    query.set('start', params.range.start);
    query.set('end', params.range.end);
  } else if (params.month) {
    query.set('year', String(params.month.year));
    query.set('month', String(params.month.month));
  }
  if (params.type) query.set('type', params.type);
  if (params.keyword) query.set('keyword', params.keyword);
  if (params.creator) query.set('creator', params.creator);
  if (params.date) query.set('date', params.date);
  else if (params.view) query.set('view', params.view);
  return withQuery(CASHBOOK_ROUTES.history, query);
}

/** 쿼리 → 딥링크 파라미터. 형식이 틀린 값은 버린다(그 조건만 기본값으로 남는다). */
export function parseHistoryLinkParams(query: {
  get(name: string): string | null;
  getAll(name: string): string[];
}): HistoryLinkParams {
  const result: HistoryLinkParams = {};

  const categories = [...new Set(query.getAll('category').filter(Boolean))];
  if (categories.length === 1) result.category = categories[0];
  else if (categories.length > 1) result.categories = categories;

  const yearRaw = query.get('year');
  const monthRaw = query.get('month');
  if (yearRaw !== null && monthRaw !== null) {
    const year = Number(yearRaw);
    const month = Number(monthRaw);
    if (Number.isInteger(year) && Number.isInteger(month) && month >= 0 && month <= 11) {
      result.month = { year, month };
    }
  }

  const start = query.get('start');
  const end = query.get('end');
  if (isValidDate(start) && isValidDate(end)) result.range = { start, end };

  const type = query.get('type');
  if (type && (ENTRY_TYPES as readonly string[]).includes(type)) {
    result.type = type as CashbookEntryType;
  }

  const keyword = query.get('keyword')?.trim();
  if (keyword) result.keyword = keyword.slice(0, 40);
  const creator = query.get('creator');
  if (creator && /^[\w-]{1,128}$/.test(creator)) result.creator = creator;

  const view = query.get('view');
  if (view && (HISTORY_VIEWS as readonly string[]).includes(view)) {
    result.view = view as HistoryLinkView;
  }
  const date = query.get('date');
  if (isValidDate(date) && !monthCursorOf(dayjs(date).toDate()).isAfter(monthCursorOf(), 'month'))
    result.date = date;
  return result;
}

/** 내역 하나의 편집 시트를 바로 여는 링크 (자동 기록 푸시와 같은 형식) */
export function buildEntryHref(entryId: string): string {
  return withQuery(CASHBOOK_ROUTES.history, new URLSearchParams({ entryId }));
}

// ── 대시보드 (/) ──

export type DashboardLinkParams = {
  period?: 'monthly' | 'yearly';
  /** 기준 기간 이름의 달·해에 든 날짜 (YYYY-MM-DD, 앱은 1일을 쓴다). 생략하면 이번 달·올해 */
  at?: string;
  group?: 'all' | 'expense' | 'income';
  /** 고정/변동 세부 필터. group이 expense·income일 때만 의미가 있다 */
  subGroup?: 'all' | 'fixed' | 'variable';
};

/** 대시보드 필터 링크. 쿼리 키는 `useDashboardFilters`의 parseFilters와 같다. 기본값은 생략한다. */
export function buildDashboardHref(params: DashboardLinkParams = {}): string {
  const query = new URLSearchParams();
  if (params.period && params.period !== 'monthly') query.set('period', params.period);
  if (params.at) query.set('at', params.at);
  const group = params.group ?? 'all';
  if (group !== 'all') {
    query.set('group', group);
    if (params.subGroup && params.subGroup !== 'all') query.set('sub', params.subGroup);
  }
  return withQuery(CASHBOOK_ROUTES.dashboard, query);
}

// ── 경제 목표 (/plan/annual) ──

export const PLAN_WIZARD_INTRO_QUERY = '?step=intro';

/** 위저드 링크. stepQuery는 `stepToQuery()` 결과나 플랜의 `wizardLastStep` (예: `?step=income&catIdx=1`) */
export function buildPlanWizardHref(stepQuery: string | null = null): string {
  return `${CASHBOOK_ROUTES.planWizard}${stepQuery ?? PLAN_WIZARD_INTRO_QUERY}`;
}

export function buildPlanItemsHref(group: 'income' | 'expense'): string {
  return withQuery(CASHBOOK_ROUTES.planItems, new URLSearchParams({ group }));
}

// ── 카테고리 AI 분석 (/analysis) ──

export type AnalysisLinkParams = {
  group: 'expense' | 'income';
  subGroup?: 'all' | 'fixed' | 'variable';
  /** 기준 달 (YYYY-MM). 생략하면 이번 달 */
  month?: string;
  /** 분석할 카테고리 이름. 비우면 범위 전체 */
  categories?: string[];
  /** 비교 대상: 'median' = 평소, YYYY-MM = 그 달. 생략하면 전월 */
  compare?: string;
};

/** 분석 페이지 링크. 쿼리 키는 `parseCategoryAnalysisParams`와 같다. */
export function buildAnalysisHref(params: AnalysisLinkParams): string {
  const query = new URLSearchParams();
  query.set('group', params.group);
  if (params.subGroup && params.subGroup !== 'all') query.set('sub', params.subGroup);
  if (params.month) query.set('at', `${params.month}-01`);
  for (const name of params.categories ?? []) query.append('cat', name);
  if (params.compare === 'median') query.set('cmp', 'median');
  else if (params.compare) query.set('cmp', `${params.compare}-01`);
  return withQuery(CASHBOOK_ROUTES.analysis, query);
}

// ── 이동 대상 (말랑이의 "페이지 이동" 인자) ──

const monthString = z.string().regex(MONTH_RE);
const dateString = z.string().regex(DATE_RE);
const groupEnum = z.enum(['expense', 'income']);
const subGroupEnum = z.enum(['all', 'fixed', 'variable']);

/**
 * 대화로 이동할 수 있는 가계부 페이지와 각 페이지가 받는 파라미터.
 * 모델이 만든 인자는 반드시 이 스키마로 검증한 뒤 `hrefForDestination`으로 링크를 만든다
 * (경로를 문자열로 직접 받지 않는다 — 가계부 밖이나 임의 URL로 보내지 못하게 한다).
 */
export const cashbookDestinationSchema = z.discriminatedUnion('page', [
  z.object({
    page: z.literal('dashboard'),
    period: z.enum(['monthly', 'yearly']).optional(),
    /** period가 monthly일 때의 달 */
    month: monthString.optional(),
    /** period가 yearly일 때의 연도 */
    year: z.number().int().min(2000).max(2100).optional(),
    group: z.enum(['all', 'expense', 'income']).optional(),
    subGroup: subGroupEnum.optional(),
  }),
  z
    .object({
      page: z.literal('history'),
      month: monthString.optional(),
      startDate: dateString.optional(),
      endDate: dateString.optional(),
      type: groupEnum.optional(),
      category: z.string().min(1).max(60).optional(),
      /** 내용(가맹점·메모)에 든 글자 */
      keyword: z.string().trim().min(1).max(40).optional(),
      /** 누가 적은 것만 볼지: 말한 사람(me) / 같은 커플의 상대(partner). 브라우저가 uid로 바꾼다 */
      author: z.enum(['me', 'partner']).optional(),
    })
    .refine((v) => (v.startDate === undefined) === (v.endDate === undefined), {
      message: 'startDate and endDate must be given together',
    }),
  z.object({
    page: z.literal('analysis'),
    group: groupEnum,
    subGroup: subGroupEnum.optional(),
    month: monthString.optional(),
    categories: z.array(z.string().min(1).max(60)).max(20).optional(),
    compare: z.union([z.literal('median'), monthString]).optional(),
  }),
  z.object({ page: z.literal('planItems'), group: groupEnum }),
  z.object({ page: z.literal('planWizard') }),
  z.object({ page: z.literal('cashflow') }),
  z.object({ page: z.literal('annualPlan') }),
  z.object({ page: z.literal('planBulkEdit') }),
  z.object({ page: z.literal('categories') }),
  z.object({ page: z.literal('orphanCategories') }),
  z.object({ page: z.literal('settings') }),
  z.object({ page: z.literal('notifications') }),
  z.object({ page: z.literal('import') }),
  z.object({ page: z.literal('aiSettings') }),
]);

export type CashbookDestination = z.infer<typeof cashbookDestinationSchema>;

/**
 * 이동 대상의 주소. 내역의 작성자 조건(`author`)은 uid가 있어야 거를 수 있어,
 * 브라우저가 커플 멤버에서 찾은 uid를 `creatorUid`로 넘긴다(없으면 작성자 조건은 빠진다).
 */
export function hrefForDestination(
  destination: CashbookDestination,
  options: { creatorUid?: string } = {}
): string {
  switch (destination.page) {
    case 'dashboard': {
      const period = destination.period ?? (destination.year !== undefined ? 'yearly' : 'monthly');
      const at =
        period === 'yearly'
          ? destination.year !== undefined
            ? `${destination.year}-01-01`
            : undefined
          : destination.month
            ? `${destination.month}-01`
            : undefined;
      return buildDashboardHref({
        period,
        at,
        group: destination.group,
        subGroup: destination.subGroup,
      });
    }
    case 'history': {
      const monthStart = destination.month ? dayjs(`${destination.month}-01`) : null;
      // 말랑이는 아직 1일~말일로 답한다. 시작일을 바꾼 커플은 답과 열린 화면이 같도록 날짜 범위로 연다
      const opensAsRange = !isCalendarMonthStart(getActiveMonthRule());
      return buildHistoryHref({
        category: destination.category,
        type: destination.type,
        month:
          monthStart && !opensAsRange
            ? { year: monthStart.year(), month: monthStart.month() }
            : undefined,
        range:
          destination.startDate && destination.endDate
            ? { start: destination.startDate, end: destination.endDate }
            : monthStart && opensAsRange
              ? { start: toLinkDate(monthStart), end: toLinkDate(monthStart.endOf('month')) }
              : undefined,
        keyword: destination.keyword,
        creator: destination.author ? options.creatorUid : undefined,
      });
    }
    case 'analysis':
      return buildAnalysisHref(destination);
    case 'planItems':
      return buildPlanItemsHref(destination.group);
    case 'planWizard':
      return buildPlanWizardHref();
    default:
      return CASHBOOK_ROUTES[destination.page];
  }
}

/** 날짜를 링크용 문자열(YYYY-MM-DD)로 */
export function toLinkDate(date: Date | dayjs.Dayjs): string {
  return dayjs(date).format(DATE_FORMAT);
}
