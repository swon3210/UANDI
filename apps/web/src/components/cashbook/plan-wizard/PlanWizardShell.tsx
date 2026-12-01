'use client';

import { useTranslations } from 'next-intl';
import { ChevronDown, ChevronLeft, X } from 'lucide-react';
import { Button, cn } from '@uandi/ui';

type PlanWizardShellProps = {
  title: string;
  subtitle?: string;
  /** 0..1 */
  progress: number;
  onPrev?: () => void;
  onNext?: () => void;
  onExit?: () => void;
  /** 카테고리 단계에서 "이 항목은 건너뛰기"(0원으로 두고 다음 항목). 전달하면 푸터에 텍스트 버튼이 보인다. */
  onSkip?: () => void;
  /** 전달하면 헤더 제목·부제가 버튼이 되어 위치 선택 시트를 연다(`wizard-step-picker`). */
  onTitleClick?: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  nextLabel?: string;
  prevLabel?: string;
  /** 다음/이전 hide 여부 */
  hideFooter?: boolean;
  children: React.ReactNode;
};

export function PlanWizardShell({
  title,
  subtitle,
  progress,
  onPrev,
  onNext,
  onExit,
  onSkip,
  onTitleClick,
  prevDisabled,
  nextDisabled,
  nextLabel,
  prevLabel,
  hideFooter = false,
  children,
}: PlanWizardShellProps) {
  const t = useTranslations('cashbook.wizard.shell');
  const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));

  return (
    <div className="flex min-h-screen flex-col bg-stone-50">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-md items-center gap-2 px-3 py-3">
          <button
            type="button"
            onClick={onPrev}
            disabled={prevDisabled || !onPrev}
            aria-label={prevLabel ?? t('prev')}
            data-testid="wizard-back"
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-full text-stone-700',
              'transition-colors hover:bg-stone-100 disabled:opacity-30'
            )}
          >
            <ChevronLeft size={20} />
          </button>
          {onTitleClick ? (
            <Button
              type="button"
              variant="ghost"
              onClick={onTitleClick}
              aria-label={t('stepPickerAria', {
                current: subtitle ? `${title} (${subtitle})` : title,
              })}
              aria-haspopup="dialog"
              data-testid="wizard-step-picker"
              className="h-auto min-w-0 flex-1 flex-col items-start gap-0 rounded-lg px-2 py-1 text-left font-normal hover:bg-stone-100"
            >
              <TitleBlock title={title} subtitle={subtitle} withChevron />
            </Button>
          ) : (
            <div className="min-w-0 flex-1">
              <TitleBlock title={title} subtitle={subtitle} />
            </div>
          )}
          <button
            type="button"
            onClick={onExit}
            disabled={!onExit}
            aria-label={t('exit')}
            data-testid="wizard-exit"
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-full text-stone-500',
              'transition-colors hover:bg-stone-100 disabled:opacity-30'
            )}
          >
            <X size={18} />
          </button>
        </div>
        <div
          className="h-1 w-full bg-stone-100"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          data-testid="wizard-progress"
        >
          <div className="h-full bg-coral-400 transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      </header>

      <main className={cn('mx-auto w-full max-w-md flex-1 px-4 pt-5', onSkip ? 'pb-40' : 'pb-32')}>
        {children}
      </main>

      {!hideFooter && (
        <footer
          className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white/95 backdrop-blur"
          data-testid="wizard-footer"
        >
          <div className="mx-auto w-full max-w-md px-4 pt-2 pb-[calc(0.75rem+var(--safe-bottom))]">
            {onSkip ? (
              <div className="mb-1 flex justify-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onSkip}
                  className="h-8 text-stone-500"
                  data-testid="wizard-skip"
                >
                  {t('skipItem')}
                </Button>
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onPrev}
                disabled={prevDisabled || !onPrev}
                className="min-w-[88px]"
                data-testid="wizard-prev"
              >
                {prevLabel ?? t('prev')}
              </Button>
              <Button
                type="button"
                onClick={onNext}
                disabled={nextDisabled || !onNext}
                className="flex-1"
                data-testid="wizard-next"
              >
                {nextLabel ?? t('next')}
              </Button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

function TitleBlock({
  title,
  subtitle,
  withChevron = false,
}: {
  title: string;
  subtitle?: string;
  withChevron?: boolean;
}) {
  return (
    <>
      <div className="w-full truncate text-[15px] font-semibold text-stone-900">{title}</div>
      {subtitle || withChevron ? (
        <div className="flex w-full min-w-0 items-center gap-0.5 text-[11px] text-stone-500">
          {subtitle ? <span className="truncate">{subtitle}</span> : null}
          {withChevron ? <ChevronDown aria-hidden className="!size-3.5 shrink-0" /> : null}
        </div>
      ) : null}
    </>
  );
}
