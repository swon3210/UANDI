'use client';

import { useTranslations } from 'next-intl';
import { Paperclip } from 'lucide-react';
import { Button } from '@uandi/ui';

type AttachHintProps = {
  /** 파일 선택을 연다 */
  onAttach: () => void;
  disabled?: boolean;
};

/**
 * 여러 건을 손으로 적은 사람에게 카드·계좌 내역을 통째로 올리는 길을 알려 주는 안내.
 * 언제 붙일지는 `lib/assistant/attach-hint.ts`가 정한다(대화당 한 번).
 */
export function AttachHint({ onAttach, disabled = false }: AttachHintProps) {
  const t = useTranslations('cashbook.assistant.attachHint');
  return (
    <aside
      data-testid="assistant-attach-hint"
      className="rounded-xl border border-dashed border-border bg-card p-3"
    >
      <p className="text-sm font-semibold text-foreground break-keep">{t('title')}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground break-keep">
        {t('description')}
      </p>
      <div className="mt-3 flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={disabled}
          onClick={onAttach}
          data-testid="assistant-attach-hint-action"
        >
          <Paperclip aria-hidden />
          {t('action')}
        </Button>
      </div>
    </aside>
  );
}
