/**
 * 다통화 금액 유틸 (docs/11-multi-currency.md).
 *
 * 금액은 커플 통화의 **최소 단위 정수**로 저장한다. KRW·JPY 는 소수 자릿수가 0 이라 원·엔 그대로,
 * USD·EUR 등은 센트 단위다($12.50 → 1250). 단위 변환은 입력(toMinorUnits)과 표시(formatMoney) 경계에서만 한다.
 */

/** 지원 통화. 순서는 선택 목록에 그대로 쓴다 */
export const CURRENCIES = ['KRW', 'USD', 'EUR', 'JPY', 'GBP', 'CAD', 'AUD'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

/** couples.currency 가 없는 기존 커플의 통화 */
export const DEFAULT_CURRENCY: CurrencyCode = 'KRW';

/** 표기 로케일 — 앱 표시 언어와 같다 */
export type MoneyLocale = 'ko' | 'en';

const INTL_TAGS: Record<MoneyLocale, string> = { ko: 'ko-KR', en: 'en-US' };

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && (CURRENCIES as readonly string[]).includes(value);
}

/** 소수 자릿수(최소 단위 지수). KRW·JPY 0, 나머지 2 */
export function currencyExponent(currency: CurrencyCode): number {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits as number;
}

/** 최소 단위 정수로 반올림한다(`|| 0` 은 -0 을 0 으로) */
export function roundMinor(amount: number): number {
  return Math.round(amount) || 0;
}

/** 주 단위(화면 입력값, 예: 12.5달러) → 최소 단위 정수(1250) */
export function toMinorUnits(major: number, currency: CurrencyCode): number {
  return roundMinor(major * 10 ** currencyExponent(currency));
}

/** 최소 단위 정수(1250) → 주 단위(12.5) */
export function fromMinorUnits(minor: number, currency: CurrencyCode): number {
  return roundMinor(minor) / 10 ** currencyExponent(currency);
}

/** 통화 기호 — USD "$", EUR "€", KRW "₩" (narrowSymbol) */
export function currencySymbol(currency: CurrencyCode, locale: MoneyLocale = 'en'): string {
  const part = new Intl.NumberFormat(INTL_TAGS[locale], {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  })
    .formatToParts(0)
    .find((p) => p.type === 'currency');
  return part?.value ?? currency;
}

/** 통화 이름 — ko "미국 달러", en "US Dollar" */
export function currencyName(currency: CurrencyCode, locale: MoneyLocale): string {
  return new Intl.DisplayNames(INTL_TAGS[locale], { type: 'currency' }).of(currency) ?? currency;
}

export type MoneyFormatOptions = {
  currency: CurrencyCode;
  locale: MoneyLocale;
};

function intlFormat(major: number, { currency, locale }: MoneyFormatOptions, extra = {}) {
  return new Intl.NumberFormat(INTL_TAGS[locale], {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    ...extra,
  }).format(major);
}

/**
 * 최소 단위 금액 표기.
 *   ko + KRW: "12,000원" (기존 표기 유지)
 *   그 외: Intl 통화 표기 — en+KRW "₩12,000", USD "$12.50", EUR "€12.50", JPY "¥1,200"
 */
export function formatMoney(minor: number, options: MoneyFormatOptions): string {
  const rounded = roundMinor(minor);
  if (options.locale === 'ko' && options.currency === 'KRW') {
    return `${rounded.toLocaleString('ko-KR')}원`;
  }
  return intlFormat(fromMinorUnits(rounded, options.currency), options) || '0';
}

/** 부호를 앞에 붙인 금액 표기. 수입 "+", 지출 "-" — ko+KRW "-12,000원", USD "-$12.50" */
export function formatSignedMoney(
  minor: number,
  sign: '+' | '-',
  options: MoneyFormatOptions
): string {
  return `${sign}${formatMoney(Math.abs(roundMinor(minor)), options)}`;
}

/**
 * 축약 표기(축 눈금·요약 카드).
 *   ko + KRW: 만/억 단위 — 12,345,000 → "1,235만", 120,000,000 → "1.2억", 1만 미만은 숫자만
 *   그 외: Intl compact — en+KRW "₩12.3M", USD "$1.2K", ko+USD "$1.2만"
 * `manDecimals` 는 ko+KRW 의 만 단위 소수 자릿수(예: 1 → "324.4만").
 */
export function formatMoneyCompact(
  minor: number,
  options: MoneyFormatOptions & { manDecimals?: number }
): string {
  const rounded = roundMinor(minor);
  if (rounded === 0) return '0';
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);

  if (options.locale === 'ko' && options.currency === 'KRW') {
    if (abs >= 100_000_000) {
      const eok = Math.round((abs / 100_000_000) * 10) / 10;
      return `${sign}${eok.toString().replace(/\.0$/, '')}억`;
    }
    if (abs >= 10_000) {
      const decimals = options.manDecimals ?? 0;
      const factor = 10 ** decimals;
      const value = Math.round((abs / 10_000) * factor) / factor;
      return `${sign}${value.toLocaleString('ko-KR', {
        minimumFractionDigits: 0,
        maximumFractionDigits: decimals,
      })}만`;
    }
    return `${sign}${abs.toLocaleString('ko-KR')}`;
  }

  return `${sign}${intlFormat(fromMinorUnits(abs, options.currency), options, {
    notation: 'compact',
    maximumFractionDigits: 1,
  })}`;
}
