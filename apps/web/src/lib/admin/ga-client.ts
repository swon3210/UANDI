import { JWT } from 'google-auth-library';
import {
  buildGaRequests,
  FEATURE_DIMENSION,
  parseGaReport,
  type GaReportResponse,
} from '@/lib/admin/ga-report';
import type { GaReport } from '@/services/admin-metrics';

/** 운영자에게 그대로 보여줘도 되는 실패 이유 */
export class GaError extends Error {}

/** E2E 에는 GA 가 없으므로 USE_GA_MOCK=true 면 정해 둔 응답을 쓴다. */
function mockReport(to: string): GaReport {
  const row = (names: string[], ...values: number[]) => ({
    dimensionValues: names.map((value) => ({ value })),
    metricValues: values.map((v) => ({ value: String(v) })),
  });
  return parseGaReport(
    to,
    [
      {
        rows: [row(['current'], 20), row(['previous'], 15)],
        metadata: { timeZone: 'Asia/Seoul' },
      },
      { rows: [row(['sign_up', 'current'], 6), row(['couple_created', 'current'], 4)] },
      { rows: [row(['/inner/cashbook', 'current'], 18)] },
    ],
    { rows: [row(['entry_add', 'current'], 9, 60), row(['budget', 'current'], 2, 5)] }
  );
}

async function post<T>(url: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (res.ok) return (await res.json()) as T;

  const { error } = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  const message = error?.message ?? '';
  console.error('[ga] Data API 실패', res.status, message);
  if (res.status === 403)
    throw new GaError(
      /has not been used|disabled/i.test(message)
        ? 'Google Cloud에서 Google Analytics Data API를 켜 주세요'
        : 'GA4 속성에 서비스 계정을 뷰어로 추가해 주세요'
    );
  if (res.status === 400 && message.includes(FEATURE_DIMENSION)) throw new FeatureNotRegistered();
  throw new GaError(`GA가 요청을 처리하지 못했어요 (${res.status})`);
}

class FeatureNotRegistered extends Error {}

/** to 로 끝나는 7일의 GA 값. 연결 설정이 없으면 null. */
export async function fetchGaReport(to: string): Promise<GaReport | null> {
  if (process.env.USE_GA_MOCK === 'true') return mockReport(to);
  const propertyId = process.env.GA4_PROPERTY_ID?.trim();
  if (!propertyId) return null;
  if (!/^\d+$/.test(propertyId))
    throw new GaError('GA4_PROPERTY_ID는 숫자로 된 속성 ID여야 해요 (G-로 시작하는 값이 아니에요)');

  // firebase-admin 의 토큰에는 Analytics 권한 범위가 없어 같은 서비스 계정으로 따로 받는다
  const key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY ?? '{}') as {
    client_email?: string;
    private_key?: string;
  };
  const { token } = await new JWT({
    email: key.client_email,
    key: key.private_key,
    scopes: ['https://www.googleapis.com/auth/analytics.readonly'],
  }).getAccessToken();
  if (!token) throw new GaError('Google 인증에 실패했어요');

  const base = `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}`;
  const requests = buildGaRequests(to);
  const [basic, features] = await Promise.all([
    post<{ reports?: GaReportResponse[] }>(`${base}:batchRunReports`, token, {
      requests: requests.basic,
    }),
    post<GaReportResponse>(`${base}:runReport`, token, requests.features).catch((e: unknown) => {
      if (e instanceof FeatureNotRegistered) return null;
      throw e;
    }),
  ]);
  return parseGaReport(to, basic.reports ?? [], features);
}
