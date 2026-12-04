'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import dayjs from 'dayjs';
import { useCategoryLabels } from '@/i18n/cashbook-labels';
import type { CashbookDestination } from '@/lib/cashbook-routes';
import { dateFormat } from '@/utils/date';

export type DestinationSummary = {
  /** 페이지 이름 (예: "내역") */
  pageLabel: string;
  /** 붙는 조건 (예: ["2026년 12월", "지출", "식비"]) */
  details: string[];
};

/** 이동 대상(`CashbookDestination`)을 이동 카드에 보여 줄 문구로 바꾼다. */
export function useDescribeDestination(): (destination: CashbookDestination) => DestinationSummary {
  const t = useTranslations('cashbook.assistant.navigation');
  const labels = useCategoryLabels();

  return useCallback(
    (destination) => {
      const month = (value: string) => dayjs(`${value}-01`).format(dateFormat('monthYear'));
      const day = (value: string) => dayjs(value).format(dateFormat('shortDate'));
      const subGroup = (value: 'all' | 'fixed' | 'variable' | undefined) =>
        value && value !== 'all' ? [t(`details.subGroup.${value}`)] : [];
      const details: string[] = [];

      switch (destination.page) {
        case 'dashboard': {
          const yearly =
            destination.period === 'yearly' ||
            (destination.period === undefined && destination.year !== undefined);
          if (yearly) {
            details.push(t('details.yearly'));
            if (destination.year !== undefined) {
              details.push(dayjs(`${destination.year}-01-01`).format(dateFormat('year')));
            }
          } else if (destination.month) {
            details.push(month(destination.month));
          }
          if (destination.group && destination.group !== 'all') {
            details.push(labels.group(destination.group), ...subGroup(destination.subGroup));
          }
          break;
        }
        case 'history':
          if (destination.startDate && destination.endDate) {
            details.push(
              t('details.range', {
                start: day(destination.startDate),
                end: day(destination.endDate),
              })
            );
          } else if (destination.month) {
            details.push(month(destination.month));
          }
          if (destination.type) details.push(labels.group(destination.type));
          if (destination.category) details.push(destination.category);
          if (destination.keyword) {
            details.push(t('details.keyword', { keyword: destination.keyword }));
          }
          break;
        case 'analysis':
          if (destination.month) details.push(month(destination.month));
          details.push(labels.group(destination.group), ...subGroup(destination.subGroup));
          details.push(...(destination.categories ?? []));
          if (destination.compare === 'median') details.push(t('details.compareMedian'));
          else if (destination.compare) {
            details.push(t('details.compareMonth', { month: month(destination.compare) }));
          }
          break;
        case 'planItems':
          details.push(labels.group(destination.group));
          break;
        default:
          break;
      }

      return { pageLabel: t(`pages.${destination.page}`), details };
    },
    [t, labels]
  );
}
