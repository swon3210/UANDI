import type { CashbookEntryType } from '../types';
import {
  DEFAULT_CURRENCY,
  formatMoney,
  formatSignedMoney,
  roundMinor,
  type CurrencyCode,
} from './money';

/** 통화 표기 로케일. 금액의 통화는 커플 통화이고(기본 KRW), 로케일은 표기 방식만 바꾼다 */
export type CurrencyLocale = 'ko' | 'en';

/**
 * 금액을 최소 단위 정수로 맞춘다. 원화는 원 단위 그대로다(docs/11-multi-currency.md).
 * (`|| 0`은 -0.4 같은 값이 -0이 되어 "-0"으로 표기되는 것을 막는다)
 */
export function toWonAmount(amount: number): number {
  return roundMinor(amount);
}

/** 최소 단위 금액 표기. ko+KRW "12,000원" / en+KRW "₩12,000" / USD "$12.50" */
export function formatCurrency(
  amount: number,
  locale: CurrencyLocale = 'ko',
  currency: CurrencyCode = DEFAULT_CURRENCY
): string {
  return formatMoney(amount, { locale, currency });
}

/** 수입은 "+", 지출은 "-" 를 붙인 금액 표기 */
export function formatAmount(
  amount: number,
  type: CashbookEntryType,
  locale: CurrencyLocale = 'ko',
  currency: CurrencyCode = DEFAULT_CURRENCY
): string {
  return formatSignedMoney(amount, type === 'income' ? '+' : '-', { locale, currency });
}
