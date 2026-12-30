'use client';

import { useTranslations } from 'next-intl';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import dayjs from 'dayjs';
import { z } from 'zod';
import {
  MAX_MONTH_START_DAY,
  monthPeriodOf,
  monthPeriodRange,
  type MonthStart,
} from '@uandi/cashbook-core';
import {
  Button,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Switch,
} from '@uandi/ui';
import { dateFormat } from '@/utils/date';

/** 왼쪽 이름, 오른쪽 입력. FormItem 기본값(세로 배치)을 덮어쓴다 */
const FIELD_ROW = 'flex flex-row items-center justify-between gap-4 space-y-0';

const LAST_DAY = 'last';
const DAY_VALUES = [
  ...Array.from({ length: MAX_MONTH_START_DAY }, (_, i) => String(i + 1)),
  LAST_DAY,
];

const monthStartSchema = z.object({
  day: z.string().refine((value) => DAY_VALUES.includes(value)),
  shiftToBusinessDay: z.boolean(),
});

type MonthStartFormValues = z.infer<typeof monthStartSchema>;

function toMonthStart({ day, shiftToBusinessDay }: MonthStartFormValues): MonthStart {
  return { day: day === LAST_DAY ? LAST_DAY : Number(day), shiftToBusinessDay };
}

type MonthStartSheetProps = {
  initialValue: MonthStart;
  /** 공휴일도 쉬는 날로 볼지(KRW 가계부) */
  useKoreanHolidays: boolean;
  /** 「지금 기간」 미리보기의 기준 날짜 */
  today: Date;
  /** 저장이 끝나면 resolve 한다. 그동안 저장 버튼이 잠긴다 */
  onSave: (value: MonthStart) => Promise<void>;
};

/**
 * 한 달 시작일 설정 시트. overlay-kit Sheet 안에서 쓴다(시트 안에서는 쿼리를 부르지 않고 props 로 받는다).
 * 명세: docs/pages/inner/cashbook-month-start-day.md
 */
export function MonthStartSheet({
  initialValue,
  useKoreanHolidays,
  today,
  onSave,
}: MonthStartSheetProps) {
  const t = useTranslations('cashbook.settings.monthStart');
  const form = useForm<MonthStartFormValues>({
    resolver: zodResolver(monthStartSchema),
    defaultValues: {
      day: String(initialValue.day),
      shiftToBusinessDay: initialValue.shiftToBusinessDay,
    },
  });
  const [day, shiftToBusinessDay] = useWatch({
    control: form.control,
    name: ['day', 'shiftToBusinessDay'],
  });

  const rule = { ...toMonthStart({ day, shiftToBusinessDay }), useKoreanHolidays };
  const period = monthPeriodOf(today, rule);
  const range = monthPeriodRange(period, rule);
  const formatEdge = (date: Date) => dayjs(date).format(dateFormat('monthDayWeekday'));

  const isSaving = form.formState.isSubmitting;

  return (
    <SheetContent
      side="bottom"
      data-testid="month-start-sheet"
      className="max-h-[90vh] overflow-y-auto rounded-t-[20px]"
    >
      <SheetHeader>
        <SheetTitle>{t('title')}</SheetTitle>
        <SheetDescription className="text-balance break-keep">{t('description')}</SheetDescription>
      </SheetHeader>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((values) => onSave(toMonthStart(values)))}
          className="mt-6 space-y-5"
        >
          <FormField
            control={form.control}
            name="day"
            render={({ field }) => (
              <FormItem className={FIELD_ROW}>
                <FormLabel className="text-sm">{t('day')}</FormLabel>
                <Select value={field.value} onValueChange={field.onChange} disabled={isSaving}>
                  <FormControl>
                    <SelectTrigger data-testid="month-start-day" className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {DAY_VALUES.map((value) => (
                      <SelectItem key={value} value={value}>
                        {value === LAST_DAY ? t('lastDay') : t('dayOption', { day: value })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="shiftToBusinessDay"
            render={({ field }) => (
              <FormItem className={FIELD_ROW}>
                <div className="space-y-1">
                  <FormLabel className="text-sm">{t('shift')}</FormLabel>
                  <p className="break-keep text-xs text-muted-foreground">
                    {useKoreanHolidays ? t('shiftHintHolidays') : t('shiftHintWeekends')}
                  </p>
                </div>
                <FormControl>
                  <Switch
                    data-testid="month-start-shift"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={isSaving}
                  />
                </FormControl>
              </FormItem>
            )}
          />

          <div
            data-testid="month-start-preview"
            aria-live="polite"
            className="space-y-1 rounded-xl bg-muted px-4 py-3"
          >
            <p className="text-xs text-muted-foreground">
              {t('preview', {
                month: dayjs(new Date(period.year, period.month, 1)).format(
                  dateFormat('monthYear')
                ),
              })}
            </p>
            <p className="text-sm font-medium tabular-nums">
              {formatEdge(range.start)} ~ {formatEdge(range.end)}
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-center text-xs text-muted-foreground">{t('sharedHint')}</p>
            <Button
              type="submit"
              data-testid="month-start-save"
              disabled={isSaving}
              className="w-full"
            >
              {isSaving ? t('saving') : t('save')}
            </Button>
          </div>
        </form>
      </Form>
    </SheetContent>
  );
}
