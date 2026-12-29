'use client';

import { useMemo } from 'react';
import dayjs from 'dayjs';
import { currentCursor, getPeriodRange } from '@/utils/date';
import type { UpcomingIncomeItem } from '@/components/dashboard/UpcomingIncomeCard';
import { useCashbookCategories } from './useCashbookCategories';
import { useRecurrencePrompts } from './useRecurrencePrompts';

/**
 * 대시보드 전체 탭의 "들어올 돈" — 이번 달에 아직 들어오지 않은 고정 수입(정기 발생).
 * docs/pages/02-dashboard.md 「그룹 탭」 참고.
 * 내역 화면의 예상 수입/지출 프롬프트(`useRecurrencePrompts`)를 그대로 써서 이중 계산 방지(G1·G2) 규칙을 맞춘다.
 * 이번 달 범위가 대시보드 월간 쿼리와 같은 키라 내역은 캐시를 공유한다.
 * `enabled`가 false면(지난 달·연간·다른 탭) 조회하지 않고 빈 목록을 돌려준다.
 */
export function useUpcomingIncome(
  coupleId: string | null,
  enabled: boolean
): { items: UpcomingIncomeItem[]; total: number } {
  const monthKey = currentCursor('monthly').format('YYYY-MM');
  const range = useMemo(() => getPeriodRange('monthly', dayjs(`${monthKey}-01`)), [monthKey]);
  const activeCoupleId = enabled ? coupleId : null;
  const { data: categories } = useCashbookCategories(activeCoupleId);
  const prompts = useRecurrencePrompts(activeCoupleId, range);

  return useMemo(() => {
    const items: UpcomingIncomeItem[] = [];
    for (const views of prompts.values()) {
      for (const v of views) {
        if (v.type !== 'income') continue;
        const category = categories?.find((c) => c.group === 'income' && c.name === v.category);
        items.push({
          id: v.id,
          category: v.category,
          date: v.date,
          amount: v.amount,
          icon: category?.icon,
          color: category?.color,
        });
      }
    }
    items.sort((a, b) => a.date.getTime() - b.date.getTime());
    return { items, total: items.reduce((sum, i) => sum + i.amount, 0) };
  }, [prompts, categories]);
}
