'use client';

import { forwardRef, useState, type ComponentProps } from 'react';
import {
  currencyExponent,
  currencySymbol,
  fromMinorUnits,
  toMinorUnits,
  type CurrencyCode,
} from '@uandi/cashbook-core/utils/money';
import { Input } from '../../components/input';
import { cn } from '../../lib/utils';

export type MoneyInputProps = Omit<
  ComponentProps<'input'>,
  'value' | 'defaultValue' | 'onChange' | 'type' | 'inputMode'
> & {
  /** 최소 단위 정수(원·센트). 비어 있으면 undefined */
  value: number | null | undefined;
  /** 입력이 바뀔 때 최소 단위 정수로 알린다. 비우면 undefined */
  onValueChange: (minor: number | undefined) => void;
  /** 커플 통화 — 소수 자릿수와 기호를 정한다 */
  currency: CurrencyCode;
  /** 음수 입력 허용(잔액 등). 기본 false */
  allowNegative?: boolean;
};

function toDraft(minor: number | null | undefined, currency: CurrencyCode): string {
  return minor == null || Number.isNaN(minor) ? '' : String(fromMinorUnits(minor, currency));
}

/**
 * 금액 입력 (docs/11-multi-currency.md). 화면엔 주 단위(12.5)를 보여 주고 값은 최소 단위 정수(1250)로 내보낸다.
 * 통화 소수 자릿수를 넘는 입력(USD 12.345)은 받지 않는다. KRW 는 기호 없이 숫자만 보여 기존 화면과 같다.
 */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(function MoneyInput(
  { value, onValueChange, currency, allowNegative = false, className, onBlur, ...props },
  ref
) {
  const exponent = currencyExponent(currency);
  // 입력 중인 문자열("12.", "-") — 포커스를 잃으면 값에서 다시 그린다
  const [draft, setDraft] = useState<string | null>(null);
  const pattern = new RegExp(
    `^${allowNegative ? '-?' : ''}\\d*${exponent > 0 ? `(\\.\\d{0,${exponent}})?` : ''}$`
  );
  const symbol = currency === 'KRW' ? null : currencySymbol(currency);

  return (
    <div className="relative">
      {symbol ? (
        <span
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        >
          {symbol}
        </span>
      ) : null}
      <Input
        ref={ref}
        type="text"
        inputMode={exponent > 0 ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={draft ?? toDraft(value, currency)}
        onChange={(e) => {
          const text = e.target.value.replace(/,/g, '').trim();
          if (!pattern.test(text)) return;
          setDraft(text);
          const empty = text === '' || text === '-' || text === '.' || text === '-.';
          onValueChange(empty ? undefined : toMinorUnits(Number(text), currency));
        }}
        onBlur={(e) => {
          setDraft(null);
          onBlur?.(e);
        }}
        className={cn(symbol && 'pl-7', className)}
        {...props}
      />
    </div>
  );
});
