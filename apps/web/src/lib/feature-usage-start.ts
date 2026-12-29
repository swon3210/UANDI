/**
 * 기능 이용 이벤트(`feature_used`)를 GA로 보내기 시작하는 시각.
 * 개인정보처리방침 16조에 따라 공지(2026-12-privacy-feature-usage)한 뒤 최소 7일이 지나 시작한다.
 * 방침 시행일(content/legal/privacy.{ko,en}.tsx)과 같은 날이어야 한다.
 */
export const FEATURE_USAGE_STARTS_AT = Date.parse('2027-01-06T00:00:00+09:00');

export function isFeatureUsageStarted(now: number): boolean {
  return now >= FEATURE_USAGE_STARTS_AT;
}
