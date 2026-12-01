/**
 * 차트용 원화 표기 (packages/ui 는 web 의 @/utils/currency 를 쓸 수 없어 따로 둔다).
 * locale 은 호출 측이 use-intl 의 useLocale() 로 넘긴다.
 */

/** 축 눈금용 축약 원화. ko: 만/억 단위, en: "₩12.3M" 같은 compact 표기 */
export function formatCompactKrw(n: number, locale: string): string {
  if (locale === 'en') {
    if (n < 1_000) return String(n);
    return `₩${n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 })}`;
  }
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}억`;
  if (n >= 10_000) return `${Math.round(n / 10_000)}만`;
  return String(n);
}

/** 툴팁용 원화. ko "12,000원" / en "₩12,000" */
export function formatKrw(n: number, locale: string): string {
  const rounded = Math.round(n);
  return locale === 'en'
    ? `₩${rounded.toLocaleString('en-US')}`
    : `${rounded.toLocaleString('ko-KR')}원`;
}
