import {
  DEFAULT_CURRENCY,
  formatMoney,
  formatMoneyCompact,
  type CurrencyCode,
} from '@uandi/cashbook-core/utils/money';

/**
 * 차트용 금액 표기 (docs/11-multi-currency.md). 금액은 통화의 최소 단위 정수이고,
 * locale 은 호출 측이 use-intl 의 useLocale() 로 넘긴다.
 */
const toMoneyLocale = (locale: string) => (locale === 'en' ? 'en' : 'ko');

/** 툴팁용 금액. ko+KRW "12,000원" / en+KRW "₩12,000" / USD "$12.50" */
export function formatChartMoney(
  minor: number,
  locale: string,
  currency: CurrencyCode = DEFAULT_CURRENCY
): string {
  return formatMoney(minor, { locale: toMoneyLocale(locale), currency });
}

/** 축 눈금용 축약 금액. ko+KRW 만/억, 그 외 "₩12.3M"·"$1.2K" */
export function formatChartMoneyCompact(
  minor: number,
  locale: string,
  currency: CurrencyCode = DEFAULT_CURRENCY
): string {
  return formatMoneyCompact(minor, { locale: toMoneyLocale(locale), currency });
}
