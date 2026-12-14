'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { ChevronRight } from 'lucide-react';
import { CategoryIcon } from '@/components/cashbook/CategoryIcon';
import { formatAmount } from '@/utils/currency';
import { dateFormat } from '@/utils/date';

export const UPCOMING_INCOME_LIMIT = 3;

export type UpcomingIncomeItem = {
  id: string;
  /** 카테고리 이름 (예: 정기급여) */
  category: string;
  /** 발생 예정일 */
  date: Date;
  /** 예상 금액 (커플 통화 최소 단위) */
  amount: number;
  icon?: string;
  color?: string;
};

type UpcomingIncomeCardProps = {
  /** 아직 들어오지 않은 고정 수입. 발생일 오름차순으로 정렬해 앞 3건만 보여준다. */
  items: UpcomingIncomeItem[];
  /** "현금흐름 보기"가 가는 곳 */
  cashflowHref: string;
  className?: string;
};

/**
 * 대시보드 전체 탭의 들어올 돈 카드.
 * 월급 전에는 수입이 소액뿐이라 이번 달이 적자처럼 읽힌다. 합계는 건드리지 않고,
 * 이번 달에 들어올 고정 수입을 "예정"으로 따로 보여준다(점선 테두리 — 실제 내역이 아니다).
 * 예정 항목이 없으면 아무것도 그리지 않는다.
 */
export function UpcomingIncomeCard({ items, cashflowHref, className }: UpcomingIncomeCardProps) {
  const t = useTranslations('dashboard.upcomingIncome');
  if (items.length === 0) return null;

  const sorted = [...items].sort((a, b) => a.date.getTime() - b.date.getTime());
  const shown = sorted.slice(0, UPCOMING_INCOME_LIMIT);
  const moreCount = sorted.length - shown.length;

  return (
    <section
      data-testid="upcoming-income"
      className={['rounded-xl border border-border bg-card p-4', className]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs text-muted-foreground">{t('title')}</h3>
        <Link
          href={cashflowHref}
          data-testid="upcoming-income-cashflow"
          className="flex items-center gap-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          {t('cashflowLink')}
          <ChevronRight size={14} aria-hidden />
        </Link>
      </div>
      <ul className="space-y-2">
        {shown.map((item) => {
          const color = item.color ?? '#78909C';
          return (
            <li
              key={item.id}
              data-testid={`upcoming-income-item-${item.category}`}
              className="flex items-center gap-3 rounded-xl border border-dashed border-border p-3"
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: color + '20', color }}
              >
                <CategoryIcon name={item.icon ?? ''} size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.category}</p>
                <p className="text-xs text-muted-foreground">
                  {t('dueDate', { date: dayjs(item.date).format(dateFormat('monthDay')) })}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-income">
                {formatAmount(item.amount, 'income')}
              </span>
            </li>
          );
        })}
      </ul>
      {moreCount > 0 ? (
        <p data-testid="upcoming-income-more" className="mt-2 text-xs text-muted-foreground">
          {t('more', { count: moreCount })}
        </p>
      ) : null}
    </section>
  );
}
