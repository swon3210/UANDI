'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Check, CircleAlert, Loader2 } from 'lucide-react';
import { Button, cn } from '@uandi/ui';
import type { ProposalStatus } from './assistant-types';

type ActionCardProps = {
  /** 카드 종류별 testid (예: `category-proposal-card`) */
  testId: string;
  status: ProposalStatus;
  /** 확인을 기다리는 동안의 제목 */
  title: string;
  /** 완료한 뒤의 제목 */
  doneTitle: string;
  /** 제목 옆 보조 표시(건수 등) */
  meta?: ReactNode;
  confirmLabel: string;
  /** 지우기처럼 되돌리기 어려운 동작이면 destructive */
  confirmVariant?: 'default' | 'destructive';
  onConfirm: () => void;
  onCancel: () => void;
  /** 확인 버튼을 막는다(고른 내역이 0건 등) */
  confirmDisabled?: boolean;
  /** failed일 때 보여 줄 사유. 없으면 일반 실패 문구 */
  errorMessage?: string;
  children?: ReactNode;
  className?: string;
  /** 카드 안 동작의 종류(`data-mode`). 같은 카드가 여러 동작을 보여 줄 때 */
  dataMode?: string;
};

/**
 * 확인 카드의 공통 틀. 말랑이가 제안한 쓰기 동작을 보여 주고, 버튼을 눌러야 실행한다.
 * pending/failed에서만 버튼이 보이고, done·dismissed는 결과만 남긴다.
 */
export function ActionCard({
  testId,
  status,
  title,
  doneTitle,
  meta,
  confirmLabel,
  confirmVariant = 'default',
  onConfirm,
  onCancel,
  confirmDisabled = false,
  errorMessage,
  children,
  className,
  dataMode,
}: ActionCardProps) {
  const t = useTranslations('cashbook.assistant.card');
  const isDone = status === 'done';
  const isDismissed = status === 'dismissed';
  const isRunning = status === 'running';
  const isFailed = status === 'failed';
  const showActions = status === 'pending' || isRunning || isFailed;

  return (
    <section
      data-testid={testId}
      data-status={status}
      data-mode={dataMode}
      className={cn('rounded-xl border border-border bg-card p-3', className)}
    >
      <header className="flex items-center gap-2">
        {isDone && (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-income/15 text-income">
            <Check size={13} strokeWidth={3} aria-hidden />
          </span>
        )}
        <h3
          className={cn(
            'min-w-0 flex-1 text-sm font-semibold break-keep',
            isDismissed ? 'text-muted-foreground' : 'text-foreground'
          )}
        >
          {isDone ? doneTitle : title}
        </h3>
        {isDismissed ? (
          <span className="shrink-0 text-xs text-muted-foreground">{t('dismissed')}</span>
        ) : (
          meta && <span className="shrink-0 text-xs text-muted-foreground">{meta}</span>
        )}
      </header>

      {children && <div className={cn('mt-3', isDismissed && 'opacity-50')}>{children}</div>}

      {isFailed && (
        <p
          role="alert"
          data-testid="action-card-error"
          className="mt-3 flex items-start gap-1.5 text-xs text-destructive"
        >
          <CircleAlert size={14} className="mt-px shrink-0" aria-hidden />
          {errorMessage ?? t('failed')}
        </p>
      )}

      {showActions && (
        <footer className="mt-3 flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isRunning}
            onClick={onCancel}
            data-testid="action-card-cancel"
          >
            {t('cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={confirmVariant}
            disabled={isRunning || confirmDisabled}
            onClick={onConfirm}
            data-testid="action-card-confirm"
          >
            {isRunning && <Loader2 className="animate-spin" aria-label={t('running')} />}
            {isFailed ? t('retry') : confirmLabel}
          </Button>
        </footer>
      )}
    </section>
  );
}
