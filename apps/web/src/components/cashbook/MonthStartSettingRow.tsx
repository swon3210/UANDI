'use client';

import { useTranslations } from 'next-intl';
import { overlay } from 'overlay-kit';
import { toast } from 'sonner';
import { ChevronRight } from 'lucide-react';
import { DEFAULT_MONTH_START, type MonthStart } from '@uandi/cashbook-core';
import { Button, Sheet } from '@uandi/ui';
import { useCoupleSettings } from '@/hooks/useCoupleSettings';
import { useUpdateCoupleMonthStart } from '@/hooks/useMonthStart';
import { MonthStartSheet } from './MonthStartSheet';

/** 가계부 설정의 "한 달 시작일" 행 (docs/pages/inner/cashbook-month-start-day.md) */
export function MonthStartSettingRow({ coupleId }: { coupleId: string | null }) {
  const t = useTranslations('cashbook.settings.monthStart');
  const { data: settings } = useCoupleSettings(coupleId);
  const updateMonthStart = useUpdateCoupleMonthStart(coupleId);
  const monthStart = settings?.monthStart ?? DEFAULT_MONTH_START;

  const dayLabel =
    monthStart.day === 'last' ? t('everyLastDay') : t('everyDay', { day: monthStart.day });

  const openSheet = () => {
    overlay.open(({ isOpen, close, unmount }) => {
      const dismiss = () => {
        close();
        setTimeout(unmount, 300);
      };
      const handleSave = async (next: MonthStart) => {
        const unchanged =
          next.day === monthStart.day && next.shiftToBusinessDay === monthStart.shiftToBusinessDay;
        if (unchanged) return dismiss();
        try {
          await updateMonthStart.mutateAsync(next);
          toast.success(t('saved'));
          dismiss();
        } catch (e) {
          console.error('[MonthStartSettingRow] month start update failed:', e);
          toast.error(t('saveFailed'));
        }
      };
      return (
        <Sheet open={isOpen} onOpenChange={(open) => !open && dismiss()}>
          <MonthStartSheet
            initialValue={monthStart}
            useKoreanHolidays={settings?.currency === 'KRW'}
            today={new Date()}
            onSave={handleSave}
          />
        </Sheet>
      );
    });
  };

  return (
    <Button
      type="button"
      variant="outline"
      data-testid="month-start-setting-row"
      disabled={!settings}
      onClick={openSheet}
      className="h-auto w-full justify-between rounded-xl bg-card p-4 text-sm font-medium"
    >
      {t('title')}
      <span className="flex items-center gap-1 font-normal text-muted-foreground">
        {monthStart.shiftToBusinessDay ? t('withShift', { label: dayLabel }) : dayLabel}
        <ChevronRight size={18} />
      </span>
    </Button>
  );
}
