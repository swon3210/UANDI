import { describe, expect, it } from 'vitest';
import {
  currencyExponent,
  formatMoney,
  formatMoneyCompact,
  formatSignedMoney,
  fromMinorUnits,
  isCurrencyCode,
  toMinorUnits,
} from '../money';
import { formatAmount, formatCurrency } from '../currency';

describe('currencyExponent', () => {
  it('원·엔은 0, 달러·유로·파운드는 2', () => {
    expect(currencyExponent('KRW')).toBe(0);
    expect(currencyExponent('JPY')).toBe(0);
    expect(currencyExponent('USD')).toBe(2);
    expect(currencyExponent('EUR')).toBe(2);
    expect(currencyExponent('GBP')).toBe(2);
  });
});

describe('toMinorUnits / fromMinorUnits', () => {
  it('주 단위를 최소 단위 정수로 바꾸고 반올림한다', () => {
    expect(toMinorUnits(12.5, 'USD')).toBe(1250);
    expect(toMinorUnits(12.345, 'USD')).toBe(1235);
    expect(toMinorUnits(0.1 + 0.2, 'USD')).toBe(30);
    expect(toMinorUnits(12000, 'KRW')).toBe(12000);
    expect(toMinorUnits(-0.001, 'USD')).toBe(0);
  });

  it('최소 단위를 주 단위로 되돌린다', () => {
    expect(fromMinorUnits(1250, 'USD')).toBe(12.5);
    expect(fromMinorUnits(12000, 'KRW')).toBe(12000);
  });
});

describe('isCurrencyCode', () => {
  it('지원 통화만 통과한다', () => {
    expect(isCurrencyCode('USD')).toBe(true);
    expect(isCurrencyCode('usd')).toBe(false);
    expect(isCurrencyCode('CNY')).toBe(false);
    expect(isCurrencyCode(undefined)).toBe(false);
  });
});

describe('formatMoney', () => {
  it('ko + KRW 는 기존처럼 "원" 을 붙인다', () => {
    expect(formatMoney(1234567, { locale: 'ko', currency: 'KRW' })).toBe('1,234,567원');
    expect(formatMoney(-0.4, { locale: 'ko', currency: 'KRW' })).toBe('0원');
  });

  it('그 외는 통화 기호 표기를 쓴다', () => {
    expect(formatMoney(1234567, { locale: 'en', currency: 'KRW' })).toBe('₩1,234,567');
    expect(formatMoney(-878958, { locale: 'en', currency: 'KRW' })).toBe('-₩878,958');
    expect(formatMoney(1250, { locale: 'en', currency: 'USD' })).toBe('$12.50');
    expect(formatMoney(1250, { locale: 'ko', currency: 'USD' })).toBe('$12.50');
    expect(formatMoney(1250, { locale: 'en', currency: 'EUR' })).toBe('€12.50');
    expect(formatMoney(1200, { locale: 'en', currency: 'JPY' })).toBe('¥1,200');
  });

  it('부호를 앞에 붙인다', () => {
    expect(formatSignedMoney(1250, '-', { locale: 'en', currency: 'USD' })).toBe('-$12.50');
    expect(formatSignedMoney(-1250, '+', { locale: 'en', currency: 'USD' })).toBe('+$12.50');
  });
});

describe('formatMoneyCompact', () => {
  it('ko + KRW 는 만/억 단위', () => {
    const o = { locale: 'ko', currency: 'KRW' } as const;
    expect(formatMoneyCompact(12_345_000, o)).toBe('1,235만');
    expect(formatMoneyCompact(120_000_000, o)).toBe('1.2억');
    expect(formatMoneyCompact(3_244_000, { ...o, manDecimals: 1 })).toBe('324.4만');
    expect(formatMoneyCompact(5_000, o)).toBe('5,000');
    expect(formatMoneyCompact(-12_345_000, o)).toBe('-1,235만');
  });

  it('그 외는 Intl compact', () => {
    expect(formatMoneyCompact(12_345_000, { locale: 'en', currency: 'KRW' })).toBe('₩12.3M');
    expect(formatMoneyCompact(123_456, { locale: 'en', currency: 'USD' })).toBe('$1.2K');
    expect(formatMoneyCompact(-123_456, { locale: 'en', currency: 'USD' })).toBe('-$1.2K');
    expect(formatMoneyCompact(0, { locale: 'en', currency: 'USD' })).toBe('0');
  });
});

describe('formatCurrency / formatAmount 통화 인자', () => {
  it('통화를 넘기면 그 통화로 표기한다', () => {
    expect(formatCurrency(1250, 'en', 'USD')).toBe('$12.50');
    expect(formatAmount(1250, 'expense', 'ko', 'USD')).toBe('-$12.50');
    expect(formatAmount(1250, 'income', 'en', 'USD')).toBe('+$12.50');
  });
});
