'use client';

import { useTranslations } from 'next-intl';
import {
  ArrowUpRight,
  CalendarDays,
  ChartPie,
  ChevronRight,
  LayoutDashboard,
  PiggyBank,
  ReceiptText,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@uandi/ui';
import type { CashbookDestination } from '@/lib/cashbook-routes';

type DetailsLinkProps = {
  /** 열 화면 — 아이콘을 고른다 */
  page: CashbookDestination['page'];
  /** 화면 이름 (예: "내역") */
  pageLabel: string;
  /** 그 화면에 붙는 조건 (예: ["2026년 12월", "지출", "식비"]) */
  details?: string[];
  onOpen: () => void;
};

const PAGE_ICONS: Partial<Record<CashbookDestination['page'], LucideIcon>> = {
  history: ReceiptText,
  dashboard: LayoutDashboard,
  analysis: ChartPie,
  cashflow: CalendarDays,
  annualPlan: PiggyBank,
  planItems: PiggyBank,
  planBulkEdit: PiggyBank,
  planWizard: PiggyBank,
};

/**
 * 말랑이가 데이터를 읽고 답한 뒤 답 아래에 붙는 "자세히 보기" 링크.
 * 답의 근거가 된 화면을 같은 조건으로 연다. 누르기 전에는 이동하지 않는다.
 * 줄 전체가 버튼이고, 제목이 누르면 일어날 일("내역에서 자세히 보기")을 그대로 말한다.
 */
export function DetailsLink({ page, pageLabel, details = [], onOpen }: DetailsLinkProps) {
  const t = useTranslations('cashbook.assistant.navigation');
  const Icon = PAGE_ICONS[page] ?? ArrowUpRight;
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onOpen}
      data-testid="details-link"
      className="h-auto w-full justify-start gap-3 whitespace-normal rounded-xl bg-secondary/60 px-3 py-2.5 text-left font-normal hover:bg-secondary active:bg-secondary"
    >
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-background text-primary"
      >
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground">
          {t('detailsTitle', { page: pageLabel })}
        </span>
        {details.length > 0 && (
          <span
            data-testid="details-link-conditions"
            className="mt-0.5 line-clamp-2 block break-keep text-xs text-muted-foreground"
          >
            {details.join(' · ')}
          </span>
        )}
      </span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-muted-foreground" />
    </Button>
  );
}
