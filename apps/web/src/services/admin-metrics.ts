import { AdminForbiddenError } from '@/services/admin';
import { getAuthHeaders } from '@/services/community-admin';

// 어드민 지표 — docs/pages/11-admin-metrics.md. 지표의 뜻은 docs/12-metrics.md.

/** 대상 of 중 count. of 가 0이면 아직 판단할 대상이 없다. */
export type MetricRatio = { count: number; of: number };

/** 전체(모두 탈퇴한 가계부 포함) / 커플 / 혼자 */
export type MetricGroups<T> = { all: T; couple: T; solo: T };

export type CoreMetrics = {
  /** 살아 있는 가계부 수. from~to 는 오늘 포함 7일(YYYY-MM-DD, 서울) */
  alive: MetricGroups<number> & { from: string; to: string };
  activation: MetricGroups<MetricRatio>;
  /** 첫 기록 4주 뒤 */
  retention: MetricGroups<MetricRatio>;
  connection: MetricRatio;
  coViewing: MetricRatio;
  /** 최근 4주 중 직접 적은 주가 0·1·2·3·4주인 가계부 수 */
  rhythm: MetricGroups<number[]>;
};

/** `coreMetricsSnapshots/{date}` 문서. 합계만 담는다(이메일·이름·uid 없음). */
export type CoreMetricsSnapshot = CoreMetrics & {
  date: string;
  measuredAt: string;
  userCount: number;
  bookCount: MetricGroups<number>;
  info: {
    /** 재면서 읽은 문서 수 */
    reads: number;
    /** 지표에서 뺀 계정 수(짝꿍 포함) */
    excludedUsers: number;
    /** 빼기로 했지만 가입자에 없는 이메일 수 */
    unknownExcluded: number;
  };
};

export type AliveTrendPoint = { date: string; alive: number };

export type AdminMetricsResponse = {
  latest: CoreMetricsSnapshot | null;
  /** 날짜 오름차순 */
  trend: AliveTrendPoint[];
};

/** 이번 7일과 그 전 7일 */
export type GaPeriodPair = { current: number; previous: number };

/** 가입한 사람은 가계부를 만들거나 초대받아 합류해야 쓸 수 있다. 내역 추가는 기존 사용자가 섞여 넣지 않는다. */
export const GA_STEPS = ['sign_up', 'couple_created', 'couple_joined'] as const;
export type GaStep = (typeof GA_STEPS)[number];

export type GaReport = {
  from: string;
  to: string;
  /** GA 속성의 시간대. 서울이 아니면 날짜 경계가 다르다 */
  timeZone: string;
  activeUsers: GaPeriodPair;
  steps: { step: GaStep; users: GaPeriodPair }[];
  /** null = `feature` 맞춤 정의가 아직 등록되지 않음 */
  features: { feature: string; users: GaPeriodPair; events: number }[] | null;
  pages: { path: string; users: GaPeriodPair }[];
};

/** report 가 null 이면 GA 연결 설정(GA4_PROPERTY_ID)이 없다 */
export type AdminGaResponse = { report: GaReport | null };

async function request<T>(path: string, fallback: string, init?: RequestInit): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(path, { ...init, headers });
  if (res.status === 403) throw new AdminForbiddenError();
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || fallback);
  }
  return (await res.json()) as T;
}

export const fetchAdminMetrics = () =>
  request<AdminMetricsResponse>('/api/admin/metrics', '지표를 불러오지 못했어요');

export const measureAdminMetrics = () =>
  request<{ latest: CoreMetricsSnapshot }>('/api/admin/metrics', '지표를 재지 못했어요', {
    method: 'POST',
  });

export const fetchAdminGa = (to: string) =>
  request<AdminGaResponse>(`/api/admin/metrics/ga?to=${to}`, 'GA 값을 불러오지 못했어요');
