'use client';

import type { ReactNode } from 'react';
import { Button, cn } from '@uandi/ui';

export type SuggestionChip<K extends string = string> = {
  key: K;
  label: string;
  icon?: ReactNode;
};

type SuggestionChipsProps<K extends string> = {
  chips: SuggestionChip<K>[];
  onSelect: (key: K) => void;
  /** 스크린리더용 묶음 이름 */
  label: string;
  disabled?: boolean;
  className?: string;
};

/** 제안 칩 줄. 좁은 화면에서는 줄바꿈한다. */
export function SuggestionChips<K extends string>({
  chips,
  onSelect,
  label,
  disabled = false,
  className,
}: SuggestionChipsProps<K>) {
  return (
    <ul aria-label={label} className={cn('flex flex-wrap gap-2', className)}>
      {chips.map((chip) => (
        <li key={chip.key}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            className="h-9 gap-1.5 rounded-full bg-card px-3.5 font-normal"
            onClick={() => onSelect(chip.key)}
            data-testid={`assistant-suggestion-${chip.key}`}
          >
            {chip.icon}
            {chip.label}
          </Button>
        </li>
      ))}
    </ul>
  );
}
