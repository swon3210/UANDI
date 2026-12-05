import {
  formatAmount as coreFormatAmount,
  formatCurrency as coreFormatCurrency,
  formatMoneyCompact,
  currencyExponent,
  fromMinorUnits,
  toMinorUnits,
  toWonAmount,
  type CashbookEntryType,
} from '@uandi/cashbook-core';
import { getActiveCurrency } from '@/lib/currency';
import { getActiveLocale, INTL_LOCALE_TAGS } from '@/lib/locale';

export { toWonAmount };

/**
 * 가계부 금액 표기 — 커플 통화(`getActiveCurrency`)와 표시 언어(`getActiveLocale`)를 따른다.
 *   ko+KRW "12,000원" / en+KRW "₩12,000" / USD "$12.50" (금액은 통화의 최소 단위 정수)
 * docs/11-multi-currency.md
 */
export function formatCurrency(amount: number): string {
  return coreFormatCurrency(amount, getActiveLocale(), getActiveCurrency());
}

export function formatAmount(amount: number, type: CashbookEntryType): string {
  return coreFormatAmount(amount, type, getActiveLocale(), getActiveCurrency());
}

/**
 * 큰 금액을 축약한다.
 *   ko+KRW: 만/억 단위 — 12,345,000 → "1,235만", 120,000,000 → "1.2억" (1만 미만은 숫자만)
 *   그 외: compact 표기 — en+KRW "₩12.3M", USD "$1.2K"
 * `manDecimals` 옵션은 ko+KRW 의 만 단위 소수 자릿수(예: 1 → "324.4만").
 */
export function formatCurrencyMan(n: number, options: { manDecimals?: number } = {}): string {
  return formatMoneyCompact(n, {
    locale: getActiveLocale(),
    currency: getActiveCurrency(),
    manDecimals: options.manDecimals,
  });
}

/**
 * 축약 금액에 통화 단위까지 붙인 표기(요약 카드·위저드 합계).
 *   ko+KRW "1,235만원" / en+KRW "₩12.3M" / USD "$1.2K" — Intl 표기는 이미 기호가 있어 그대로 쓴다.
 */
export function formatMoneyShort(n: number, options: { manDecimals?: number } = {}): string {
  const compact = formatCurrencyMan(n, options);
  return isKoreanWon() ? `${compact}원` : compact;
}

/** 금액 입력칸 옆 단위. ko+KRW "원", 그 외 통화 코드("KRW", "USD") */
export function formatCurrencyUnit(): string {
  return isKoreanWon() ? '원' : getActiveCurrency();
}

/*
 * 직접 그리는 금액 입력칸(예산 그리드·평균 입력)용. 값은 최소 단위 정수, 화면은 주 단위다.
 * 단일 금액 폼 필드는 `@uandi/ui` 의 MoneyInput 을 쓴다.
 */

/** 포커스가 없을 때 보여 줄 값 — KRW "45,000", USD "1,234.5". 0 이면 빈 칸 */
export function formatAmountInput(minor: number): string {
  if (!Number.isFinite(minor) || minor === 0) return '';
  const currency = getActiveCurrency();
  return fromMinorUnits(minor, currency).toLocaleString(INTL_LOCALE_TAGS[getActiveLocale()], {
    maximumFractionDigits: currencyExponent(currency),
  });
}

/** 포커스를 받았을 때 편집할 값 — 쉼표 없는 주 단위. 0 이면 빈 칸 */
export function amountInputDraft(minor: number): string {
  return !Number.isFinite(minor) || minor === 0
    ? ''
    : String(fromMinorUnits(minor, getActiveCurrency()));
}

/**
 * 입력 문자열을 다듬어 최소 단위로 읽는다. 숫자와(소수 통화면) 소수점 하나만 남기고,
 * 통화 소수 자릿수를 넘는 자리는 버린다. 빈 칸은 0.
 */
export function parseAmountInput(raw: string): { draft: string; minor: number } {
  const currency = getActiveCurrency();
  const exponent = currencyExponent(currency);
  let draft = raw.replace(exponent > 0 ? /[^\d.]/g : /[^\d]/g, '');
  const dot = draft.indexOf('.');
  if (dot !== -1) {
    draft = `${draft.slice(0, dot)}.${draft
      .slice(dot + 1)
      .replace(/\./g, '')
      .slice(0, exponent)}`;
  }
  const major = draft === '' || draft === '.' ? 0 : Number(draft);
  return { draft, minor: toMinorUnits(major, currency) };
}

/** 입력 중인 문자열("7000000")에 천 단위 쉼표를 넣어 보여 준다 — 자릿수 실수가 눈에 보이게 */
export function groupAmountDraft(draft: string): string {
  const [integer, ...rest] = draft.split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return rest.length > 0 ? `${grouped}.${rest.join('')}` : grouped;
}

/** 금액 입력칸의 모바일 키패드 — 소수 통화면 소수점 키패드 */
export function amountInputMode(): 'decimal' | 'numeric' {
  return currencyExponent(getActiveCurrency()) > 0 ? 'decimal' : 'numeric';
}

function isKoreanWon(): boolean {
  return getActiveLocale() === 'ko' && getActiveCurrency() === 'KRW';
}

/**
 * 환율처럼 소수 2자리까지 보여주는 원화 표기.
 *   ko: "1,394.50원" / en: "₩1,394.50" (음수는 부호를 맨 앞에 붙인다)
 */
export function formatKrwRate(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}${coreFormatCurrency(1, getActiveLocale()).replace('1', formatRateNumber(Math.abs(value)))}`;
}

/** 원화 기호 없이 소수 2자리로 고정한 숫자 표기 (기호를 따로 스타일링할 때) */
export function formatRateNumber(value: number): string {
  return value.toLocaleString(INTL_LOCALE_TAGS[getActiveLocale()], {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
