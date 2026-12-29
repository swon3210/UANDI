import { GA_STEPS, type GaPeriodPair, type GaReport } from '@/services/admin-metrics';

/**
 * GA4 Data API(v1beta) 요청·응답 변환의 순수 로직(docs/pages/11-admin-metrics.md 「GA로 보는 이유」).
 * 날짜 범위를 두 개 보내면 응답의 마지막 차원에 범위 이름(current/previous)이 붙는다.
 */
type GaRow = { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] };
export type GaReportResponse = { rows?: GaRow[]; metadata?: { timeZone?: string } };

export const FEATURE_DIMENSION = 'customEvent:feature';
const PAGE_LIMIT = 8;
const DAY_MS = 24 * 60 * 60 * 1000;

const shiftDay = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

const eventIs = (...values: string[]) => ({
  filter: { fieldName: 'eventName', inListFilter: { values } },
});

/** to 로 끝나는 7일과 그 전 7일을 묻는 요청들 */
export function buildGaRequests(to: string) {
  const dateRanges = [
    { name: 'current', startDate: shiftDay(to, -6), endDate: to },
    { name: 'previous', startDate: shiftDay(to, -13), endDate: shiftDay(to, -7) },
  ];
  return {
    /** batchRunReports 한 번에 보낸다: 활성 사용자, 단계, 화면 */
    basic: [
      { dateRanges, metrics: [{ name: 'activeUsers' }] },
      {
        dateRanges,
        dimensions: [{ name: 'eventName' }],
        metrics: [{ name: 'totalUsers' }],
        dimensionFilter: eventIs(...GA_STEPS),
      },
      {
        dateRanges,
        dimensions: [{ name: 'pagePath' }],
        metrics: [{ name: 'totalUsers' }],
        dimensionFilter: eventIs('page_view'),
      },
    ],
    /** 맞춤 정의가 등록되지 않으면 요청 전체가 실패하므로 따로 보낸다 */
    features: {
      dateRanges,
      dimensions: [{ name: FEATURE_DIMENSION }],
      metrics: [{ name: 'totalUsers' }, { name: 'eventCount' }],
      dimensionFilter: eventIs('feature_used'),
    },
  };
}

type Cell = { users: GaPeriodPair; events: number };

/** 첫 차원(없으면 '')별로 두 기간의 값을 모은다 */
function collect(res: GaReportResponse | undefined): Map<string, Cell> {
  const cells = new Map<string, Cell>();
  for (const row of res?.rows ?? []) {
    const names = (row.dimensionValues ?? []).map((d) => d.value ?? '');
    const range = names.at(-1);
    if (range !== 'current' && range !== 'previous') continue;
    const key = names.length > 1 ? names[0]! : '';
    const cell = cells.get(key) ?? { users: { current: 0, previous: 0 }, events: 0 };
    cell.users[range] = Number(row.metricValues?.[0]?.value ?? 0);
    if (range === 'current') cell.events = Number(row.metricValues?.[1]?.value ?? 0);
    cells.set(key, cell);
  }
  return cells;
}

const byUsers = (a: { users: GaPeriodPair }, b: { users: GaPeriodPair }) =>
  b.users.current - a.users.current || b.users.previous - a.users.previous;

export function parseGaReport(
  to: string,
  basic: GaReportResponse[],
  features: GaReportResponse | null
): GaReport {
  const [active, steps, pages] = basic;
  const none: GaPeriodPair = { current: 0, previous: 0 };
  const stepCells = collect(steps);
  return {
    from: shiftDay(to, -6),
    to,
    timeZone: active?.metadata?.timeZone ?? '',
    activeUsers: collect(active).get('')?.users ?? none,
    steps: GA_STEPS.map((step) => ({ step, users: stepCells.get(step)?.users ?? none })),
    features:
      features &&
      [...collect(features)]
        .filter(([feature]) => feature !== '(not set)')
        .map(([feature, cell]) => ({ feature, ...cell }))
        .sort(byUsers),
    pages: [...collect(pages)]
      .map(([path, { users }]) => ({ path, users }))
      .filter((p) => p.users.current > 0)
      .sort(byUsers)
      .slice(0, PAGE_LIMIT),
  };
}
