import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@uandi/ui';

type Props = {
  label: string;
  /** 한 달 시작일이 1일이 아닐 때 이름 아래에 함께 보여 주는 날짜 범위("12.24 ~ 1.24") */
  rangeLabel?: string;
  canGoNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** 라벨 클릭 시 기간 직접 선택 UI를 연다 */
  onLabelClick?: () => void;
};

export function PeriodNavigator({
  label,
  rangeLabel,
  canGoNext,
  onPrev,
  onNext,
  onLabelClick,
}: Props) {
  const t = useTranslations('dashboard.period');
  return (
    <div
      data-testid="period-navigator"
      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2 py-1"
    >
      <Button
        variant="ghost"
        size="icon"
        onClick={onPrev}
        data-testid="period-prev"
        aria-label={t('prev')}
      >
        <ChevronLeft size={18} />
      </Button>
      <Button
        variant="ghost"
        onClick={onLabelClick}
        disabled={!onLabelClick}
        aria-label={t('pickLabel', { label: rangeLabel ? `${label} (${rangeLabel})` : label })}
        className="h-auto min-h-10 flex-1 flex-col gap-0 py-1 text-sm font-medium disabled:opacity-100"
      >
        <span data-testid="period-nav-label">{label}</span>
        {rangeLabel ? (
          <span
            data-testid="period-nav-range"
            className="text-xs font-normal tabular-nums text-muted-foreground"
          >
            {rangeLabel}
          </span>
        ) : null}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={onNext}
        disabled={!canGoNext}
        data-testid="period-next"
        aria-label={t('next')}
      >
        <ChevronRight size={18} />
      </Button>
    </div>
  );
}
