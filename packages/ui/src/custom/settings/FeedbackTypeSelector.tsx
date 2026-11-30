'use client';

import { useTranslations } from 'use-intl';
import { Bug, Lightbulb, MessageCircle, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

export type FeedbackType = 'bug' | 'idea' | 'other';

/** 유형별 아이콘. 라벨은 messages ui.feedback.types.* */
export const FEEDBACK_TYPE_OPTIONS: { value: FeedbackType; Icon: LucideIcon }[] = [
  { value: 'bug', Icon: Bug },
  { value: 'idea', Icon: Lightbulb },
  { value: 'other', Icon: MessageCircle },
];

export type FeedbackTypeSelectorProps = {
  value: FeedbackType | null;
  onValueChange: (value: FeedbackType) => void;
  disabled?: boolean;
  'aria-invalid'?: boolean;
};

/** 의견 보내기 유형 세그먼트(버그/의견/기타). 기본값 없이 시작한다. */
export function FeedbackTypeSelector({
  value,
  onValueChange,
  disabled,
  'aria-invalid': ariaInvalid,
}: FeedbackTypeSelectorProps) {
  const t = useTranslations('ui.feedback.types');
  return (
    <div role="radiogroup" aria-invalid={ariaInvalid} className="grid grid-cols-3 gap-2">
      {FEEDBACK_TYPE_OPTIONS.map(({ value: option, Icon }) => {
        const selected = value === option;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={selected}
            data-testid={`feedback-type-${option}`}
            disabled={disabled}
            onClick={() => onValueChange(option)}
            className={cn(
              'flex flex-col items-center gap-1 rounded-[10px] border px-3 py-3 text-sm font-medium transition-colors disabled:opacity-50',
              selected
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border bg-card text-foreground hover:bg-accent',
              ariaInvalid && !selected && 'border-destructive/60'
            )}
          >
            <Icon size={18} aria-hidden />
            {t(option)}
          </button>
        );
      })}
    </div>
  );
}
