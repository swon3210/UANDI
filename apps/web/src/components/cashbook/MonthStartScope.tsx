'use client';

import { Fragment, type ReactNode } from 'react';
import { MascotLoader } from '@/components/MascotLoader';
import { MonthRuleSettledContext, useMonthRule } from '@/hooks/useMonthStart';
import { DEFAULT_MONTH_RULE, setActiveMonthRule } from '@/lib/month-start';

/**
 * 한 달 시작일 규칙을 기간 계산 유틸에 알린다 (docs/pages/inner/cashbook-month-start-day.md).
 * `CurrencyScope` 와 같은 방식으로, 규칙이 바뀌면 가계부 화면을 다시 그려 기간을 처음부터 계산한다.
 * 규칙을 아직 모르면 틀린 기간의 금액이 잠깐 보이지 않도록 로딩을 보여 준다.
 */
export function MonthStartScope({ children }: { children: ReactNode }) {
  const { rule, isSettled } = useMonthRule();
  setActiveMonthRule(rule ?? DEFAULT_MONTH_RULE);
  if (!rule) return <MascotLoader fullScreen />;

  // 보정이 꺼져 있으면 공휴일을 보든 안 보든 기간이 같다
  const shift = rule.shiftToBusinessDay && (rule.useKoreanHolidays ? 'holidays' : 'weekends');
  return (
    <MonthRuleSettledContext.Provider value={isSettled}>
      <Fragment key={`${rule.day}:${shift}`}>{children}</Fragment>
    </MonthRuleSettledContext.Provider>
  );
}
