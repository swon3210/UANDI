'use client';

import { useTranslations } from 'next-intl';
import { CalendarClock } from 'lucide-react';
import { Badge } from '@uandi/ui';
import type { RecurringSchedule } from '@uandi/cashbook-core';
import { useFormatRecurrence } from '@/i18n/cashbook-labels';

type RecurringBadgeProps = {
  schedule?: RecurringSchedule | null;
};

export function RecurringBadge({ schedule }: RecurringBadgeProps) {
  const t = useTranslations('cashbook');
  const formatRecurrence = useFormatRecurrence();
  if (!schedule || !schedule.enabled) return null;

  return (
    <Badge
      variant="secondary"
      data-testid="category-recurrence-badge"
      className="gap-1 font-normal text-muted-foreground"
    >
      <CalendarClock size={12} />
      {formatRecurrence(schedule)}
      {schedule.autoRecord && (
        <span data-testid="category-auto-record-mark" className="text-primary">
          {t('autoRecordMark')}
        </span>
      )}
    </Badge>
  );
}
