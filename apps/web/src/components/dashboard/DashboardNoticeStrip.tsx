'use client';

import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Button, cn } from '@uandi/ui';

type DashboardNoticeStripProps = {
  /** 가장 급한 알림의 아이콘 */
  icon: ReactNode;
  /** 가장 급한 알림 한 줄 */
  title: string;
  /** 나머지 알림 표시("외 1건"). 없으면 생략 */
  moreLabel?: string;
  onClick: () => void;
  className?: string;
};

/**
 * 대시보드 상단 알림 한 줄. 권유·요청·초대 카드를 쌓아 두면 숫자가 화면 아래로 밀려서,
 * 가장 급한 한 건만 한 줄로 보여 주고 누르면 시트에서 전부 본다.
 */
export function DashboardNoticeStrip({
  icon,
  title,
  moreLabel,
  onClick,
  className,
}: DashboardNoticeStripProps) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      data-testid="dashboard-notice-strip"
      className={cn(
        'h-auto w-full justify-between gap-2 rounded-xl border-coral-200 bg-coral-50/60 px-3 py-2.5 text-left font-normal',
        className
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 text-primary">{icon}</span>
        <span className="truncate text-sm font-medium text-foreground">{title}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
        {moreLabel ? (
          <span
            data-testid="dashboard-notice-more"
            className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary"
          >
            {moreLabel}
          </span>
        ) : null}
        <ChevronRight size={16} aria-hidden />
      </span>
    </Button>
  );
}
