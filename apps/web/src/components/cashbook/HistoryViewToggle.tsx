'use client';

import { useTranslations } from 'next-intl';
import { CalendarDays, List } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@uandi/ui';

export type HistoryView = 'list' | 'calendar';

type HistoryViewToggleProps = {
  value: HistoryView;
  onChange: (view: HistoryView) => void;
};

/** 내역 화면의 보기 전환(목록 | 달력). 명세: docs/pages/inner/cashbook-calendar.md */
export function HistoryViewToggle({ value, onChange }: HistoryViewToggleProps) {
  const t = useTranslations('cashbook.history.calendar');

  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as HistoryView)}>
      <TabsList className="h-9" aria-label={t('viewLabel')} data-testid="history-view-toggle">
        <TabsTrigger value="list" className="gap-1.5 py-2" data-testid="history-view-list">
          <List size={15} aria-hidden />
          {t('viewList')}
        </TabsTrigger>
        <TabsTrigger value="calendar" className="gap-1.5 py-2" data-testid="history-view-calendar">
          <CalendarDays size={15} aria-hidden />
          {t('viewCalendar')}
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
