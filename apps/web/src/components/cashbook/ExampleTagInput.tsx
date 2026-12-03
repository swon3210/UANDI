'use client';

import { useTranslations } from 'next-intl';
import { forwardRef, useState, type ComponentProps, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { Input } from '@uandi/ui';
import { CATEGORY_EXAMPLES_MAX } from '@/utils/cashbook-category-draft';

export const EXAMPLES_MAX = CATEGORY_EXAMPLES_MAX;

type ExampleChipListProps = {
  value: string[];
  onRemove: (item: string) => void;
};

export function ExampleChipList({ value, onRemove }: ExampleChipListProps) {
  const t = useTranslations('cashbook.examples');
  if (value.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {value.map((item) => (
        <span
          key={item}
          data-testid={`example-chip-${item}`}
          className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs"
        >
          {item}
          <button
            type="button"
            aria-label={t('remove', { item })}
            className="text-muted-foreground hover:text-foreground"
            onClick={() => onRemove(item)}
          >
            <X size={12} />
          </button>
        </span>
      ))}
    </div>
  );
}

type ExampleTagInputProps = {
  value: string[];
  onAdd: (item: string) => void;
  onRemoveLast: () => void;
} & Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'onKeyDown' | 'onBlur' | 'ref'>;

export const ExampleTagInput = forwardRef<HTMLInputElement, ExampleTagInputProps>(
  function ExampleTagInput({ value, onAdd, onRemoveLast, placeholder, disabled, ...rest }, ref) {
    const t = useTranslations('cashbook.examples');
    const resolvedPlaceholder = placeholder ?? t('placeholder');
    const [draft, setDraft] = useState('');
    const reachedMax = value.length >= EXAMPLES_MAX;

    const handleAdd = () => {
      const trimmed = draft.trim();
      if (!trimmed) return;
      if (trimmed.length > 20) return;
      if (value.includes(trimmed)) {
        setDraft('');
        return;
      }
      if (reachedMax) return;
      onAdd(trimmed);
      setDraft('');
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAdd();
        return;
      }
      if (e.key === 'Backspace' && draft === '' && value.length > 0) {
        e.preventDefault();
        onRemoveLast();
      }
    };

    return (
      <Input
        {...rest}
        ref={ref}
        value={draft}
        placeholder={reachedMax ? t('max', { max: EXAMPLES_MAX }) : resolvedPlaceholder}
        disabled={disabled || reachedMax}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleAdd}
      />
    );
  }
);
