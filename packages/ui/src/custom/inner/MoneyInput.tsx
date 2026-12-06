'use client';

import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
} from 'react';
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
  // 폼 기본값으로 '' 가 들어오는 호출부가 있다(현금흐름 설정). 숫자가 아니면 빈 칸으로 그린다 —
  // '' 를 0으로 그리면 칸엔 "0"이 보이는데 폼 값은 비어 있어 "금액을 입력해주세요"가 뜬다.
  return typeof minor !== 'number' || Number.isNaN(minor)
    ? ''
    : String(fromMinorUnits(minor, currency));
}

/** "-1234567.5" → "-1,234,567.5". 정수부에만 천 단위 쉼표를 넣는다 */
function withGrouping(text: string): string {
  const negative = text.startsWith('-');
  const [integer, ...rest] = (negative ? text.slice(1) : text).split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${grouped}${rest.length > 0 ? `.${rest.join('')}` : ''}`;
}

/** 쉼표를 뺀 글자 수 기준 위치(count)가 쉼표 넣은 문자열에서 몇 번째 칸인지 */
function caretAfter(formatted: string, count: number): number {
  if (count <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    if (formatted[i] !== ',') seen += 1;
    if (seen === count) return i + 1;
  }
  return formatted.length;
}

/**
 * 금액 입력 (docs/11-multi-currency.md). 화면엔 주 단위(12.5)를 보여 주고 값은 최소 단위 정수(1250)로 내보낸다.
 * 통화 소수 자릿수를 넘는 입력(USD 12.345)은 받지 않는다. KRW 는 기호 없이 숫자만 보여 기존 화면과 같다.
 * 입력 중에도 천 단위 쉼표를 넣어 자릿수 실수(300만 ↔ 3,000만)가 눈에 보이게 한다.
 */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(function MoneyInput(
  { value, onValueChange, currency, allowNegative = false, className, onBlur, onFocus, ...props },
  ref
) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);
  // 쉼표를 다시 넣으면 커서가 맨 끝으로 튀므로, 입력 직후 "쉼표 뺀 글자 수" 기준으로 되돌린다
  const pendingCaret = useRef<number | null>(null);
  const exponent = currencyExponent(currency);
  // 입력 중인 문자열("12.", "-") — 포커스를 잃으면 값에서 다시 그린다
  const [draft, setDraft] = useState<string | null>(null);
  const pattern = new RegExp(
    `^${allowNegative ? '-?' : ''}\\d*${exponent > 0 ? `(\\.\\d{0,${exponent}})?` : ''}$`
  );
  const symbol = currency === 'KRW' ? null : currencySymbol(currency);
  const display = withGrouping(draft ?? toDraft(value, currency));

  // DOM 커서 위치 동기화 — 렌더로 value가 바뀐 직후에만 실행한다
  useLayoutEffect(() => {
    const count = pendingCaret.current;
    const el = inputRef.current;
    if (count === null || !el) return;
    pendingCaret.current = null;
    const pos = caretAfter(display, count);
    el.setSelectionRange(pos, pos);
  }, [display]);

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
        ref={inputRef}
        type="text"
        inputMode={exponent > 0 ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={display}
        onChange={(e) => {
          const raw = e.target.value;
          const text = raw.replace(/,/g, '').trim();
          if (!pattern.test(text)) return;
          const caret = e.target.selectionStart ?? raw.length;
          pendingCaret.current = raw.slice(0, caret).replace(/,/g, '').length;
          setDraft(text);
          const empty = text === '' || text === '-' || text === '.' || text === '-.';
          onValueChange(empty ? undefined : toMinorUnits(Number(text), currency));
        }}
        onFocus={(e) => {
          // 미리 채워진 0 앞뒤에 숫자를 이어 쳐서 10배가 되는 일을 막는다 — 0은 통째로 선택해 덮어쓰게 한다
          if (value === 0) e.target.select();
          onFocus?.(e);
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
