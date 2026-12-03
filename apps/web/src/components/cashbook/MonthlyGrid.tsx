'use client';

import { useMonthLabels } from '@/i18n/cashbook-labels';
import { useState } from 'react';
import { cn } from '@uandi/ui';
import {
  formatMoneyShort,
  amountInputDraft,
  amountInputMode,
  formatAmountInput,
  parseAmountInput,
} from '@/utils/currency';

type MonthlyGridProps = {
  /** 길이 12 — 1월=index 0 */
  values: number[];
  onChange: (values: number[]) => void;
  /** 변경 셀에 highlight 표시 (일괄수정에서 사용) */
  highlightChanged?: boolean;
  /** 비교 기준값 (highlight 계산에 사용). 길이 12. */
  baseline?: number[];
  /** 셀 disabled 여부 */
  disabled?: boolean;
  /** Tailwind 컬럼 grid (기본 4열) */
  columnsClassName?: string;
  className?: string;
  inputTestIdPrefix?: string;
};

export function MonthlyGrid({
  values,
  onChange,
  highlightChanged = false,
  baseline,
  disabled = false,
  columnsClassName = 'grid-cols-3 sm:grid-cols-4',
  className,
  inputTestIdPrefix,
}: MonthlyGridProps) {
  const monthLabels = useMonthLabels();
  return (
    <div className={cn('grid gap-2', columnsClassName, className)}>
      {values.map((value, idx) => {
        const changed = highlightChanged && baseline ? baseline[idx] !== value : false;
        return (
          <MonthCell
            monthLabel={monthLabels[idx]}
            key={idx}
            month={idx + 1}
            value={value}
            disabled={disabled}
            changed={changed}
            testId={inputTestIdPrefix ? `${inputTestIdPrefix}-${idx + 1}` : undefined}
            onChange={(next) => {
              const arr = values.slice();
              arr[idx] = next;
              onChange(arr);
            }}
          />
        );
      })}
    </div>
  );
}

type MonthCellProps = {
  month: number;
  value: number;
  disabled: boolean;
  changed: boolean;
  testId?: string;
  onChange: (next: number) => void;
};

function MonthCell({
  month,
  monthLabel,
  value,
  disabled,
  changed,
  testId,
  onChange,
}: MonthCellProps & { monthLabel: string }) {
  /** focus 중에만 사용하는 draft. null = unfocused (formatted prop 직접 표시) */
  const [draft, setDraft] = useState<string | null>(null);
  const focused = draft !== null;
  const display = focused ? draft! : formatAmountInput(value);

  return (
    <label
      className={cn(
        'flex min-w-0 flex-col gap-1 rounded-xl border px-2.5 py-2 transition-colors',
        changed ? 'border-coral-300 bg-coral-50/60' : 'border-stone-200 bg-white',
        disabled && 'opacity-60'
      )}
    >
      <span className="text-[11px] font-medium text-stone-500">{monthLabel}</span>
      <input
        type="text"
        inputMode={amountInputMode()}
        aria-label={monthLabel}
        disabled={disabled}
        value={display}
        data-testid={testId}
        onFocus={() => setDraft(amountInputDraft(value))}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          const { draft: next, minor } = parseAmountInput(e.target.value);
          setDraft(next);
          onChange(minor);
        }}
        className={cn(
          'w-full bg-transparent text-right text-[15px] font-semibold tabular-nums text-stone-900 outline-none',
          'placeholder:text-stone-300'
        )}
        placeholder="0"
      />
      {value > 0 && !focused && (
        <span className="text-right text-[10px] text-stone-400">{formatMoneyShort(value)}</span>
      )}
    </label>
  );
}
