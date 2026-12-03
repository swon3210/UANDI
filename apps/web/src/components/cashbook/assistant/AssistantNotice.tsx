'use client';

import { useTranslations } from 'next-intl';
import { PencilLine, RotateCcw } from 'lucide-react';
import { Button } from '@uandi/ui';
import type { AssistantNoticeVariant } from './assistant-types';

type AssistantNoticeProps = {
  variant: AssistantNoticeVariant;
  /** 금액·카테고리 직접 입력 폼 열기. 말랑이가 답하지 못했을 때만 내역을 손으로 적을 길을 준다 */
  onManualEntry: () => void;
  /** 일시 오류일 때만: 방금 요청을 다시 보낸다 */
  onRetry?: () => void;
};

/** 말랑이가 답하지 못했을 때의 안내(AI 한도 초과·일시 오류). */
export function AssistantNotice({ variant, onManualEntry, onRetry }: AssistantNoticeProps) {
  const t = useTranslations('cashbook.assistant.notice');
  return (
    <aside
      role="status"
      data-testid="assistant-notice"
      data-variant={variant}
      className="rounded-xl border border-border bg-card p-3"
    >
      <p className="text-sm font-semibold text-foreground">{t(`${variant}.title`)}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground break-keep">
        {t(`${variant}.description`)}
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {variant === 'failed' && onRetry && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5"
            onClick={onRetry}
            data-testid="assistant-notice-retry"
          >
            <RotateCcw aria-hidden />
            {t('retry')}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={onManualEntry}
          data-testid="assistant-notice-manual"
        >
          <PencilLine aria-hidden />
          {t('manualEntry')}
        </Button>
      </div>
    </aside>
  );
}
