'use client';

import { useTranslations } from 'next-intl';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  Switch,
  Button,
  Separator,
} from '@uandi/ui';

const notificationSettingsSchema = z.object({
  // 미입력 리마인더 · 주간 요약 푸시(docs/pages/inner/cashbook-engagement-push.md)
  inactivityReminder: z.object({
    enabled: z.boolean(),
  }),
  weeklySummary: z.object({
    enabled: z.boolean(),
  }),
  budgetWarning: z.object({
    enabled: z.boolean(),
    selfAlertInApp: z.boolean(),
  }),
  recurringTransaction: z.object({
    enabled: z.boolean(),
  }),
  recordRequest: z.object({
    enabled: z.boolean(),
  }),
  announcement: z.object({
    enabled: z.boolean(),
  }),
});

/** 모든 토글 행을 같은 모양으로: 왼쪽 제목(+설명), 오른쪽 스위치. FormItem 기본값(세로 배치)을 덮어쓴다 */
const SWITCH_ROW = 'flex flex-row items-center justify-between gap-4 space-y-0';

export type NotificationSettingsFormValues = z.infer<typeof notificationSettingsSchema>;

type NotificationSettingsFormProps = {
  defaultValues: NotificationSettingsFormValues;
  onSave: (data: NotificationSettingsFormValues) => void;
  isSaving: boolean;
};

export function NotificationSettingsForm({
  defaultValues,
  onSave,
  isSaving,
}: NotificationSettingsFormProps) {
  const t = useTranslations('cashbook.notifications.form');
  const form = useForm<NotificationSettingsFormValues>({
    resolver: zodResolver(notificationSettingsSchema),
    defaultValues,
  });

  const budgetWarningEnabled = useWatch({ control: form.control, name: 'budgetWarning.enabled' });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSave)} className="space-y-6">
        {/* 기록 알림 — 미입력 리마인더 · 주간 요약 */}
        <div className="space-y-4">
          <h3 className="text-base font-semibold">{t('reminderTitle')}</h3>

          <FormField
            control={form.control}
            name="inactivityReminder.enabled"
            render={({ field }) => (
              <FormItem className={SWITCH_ROW}>
                <div className="space-y-1">
                  <FormLabel className="text-sm">{t('inactivityReminder')}</FormLabel>
                  <p className="break-keep text-xs text-muted-foreground">
                    {t('inactivityReminderHint')}
                  </p>
                </div>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="inactivity-reminder-switch"
                  />
                </FormControl>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="weeklySummary.enabled"
            render={({ field }) => (
              <FormItem className={SWITCH_ROW}>
                <div className="space-y-1">
                  <FormLabel className="text-sm">{t('weeklySummary')}</FormLabel>
                  <p className="break-keep text-xs text-muted-foreground">
                    {t('weeklySummaryHint')}
                  </p>
                </div>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="weekly-summary-switch"
                  />
                </FormControl>
              </FormItem>
            )}
          />
        </div>

        <Separator />

        {/* 예산 경고 알림 */}
        <div className="space-y-4">
          <h3 className="text-base font-semibold">{t('budgetTitle')}</h3>

          <FormField
            control={form.control}
            name="budgetWarning.enabled"
            render={({ field }) => (
              <FormItem className={SWITCH_ROW}>
                <FormLabel className="text-sm">{t('enable')}</FormLabel>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="budget-warning-switch"
                  />
                </FormControl>
              </FormItem>
            )}
          />

          {budgetWarningEnabled && (
            <FormField
              control={form.control}
              name="budgetWarning.selfAlertInApp"
              render={({ field }) => (
                <FormItem className={SWITCH_ROW}>
                  <div className="space-y-1">
                    <FormLabel className="text-sm">{t('selfAlert')}</FormLabel>
                    <p className="break-keep text-xs text-muted-foreground">{t('selfAlertHint')}</p>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      data-testid="budget-warning-self-in-app-switch"
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          )}
        </div>

        <Separator />

        {/* 고정 지출·수입 알림 */}
        <div className="space-y-4">
          <h3 className="text-base font-semibold">{t('recurringTitle')}</h3>

          <FormField
            control={form.control}
            name="recurringTransaction.enabled"
            render={({ field }) => (
              <FormItem className={SWITCH_ROW}>
                <div className="space-y-1">
                  <FormLabel className="text-sm">{t('enable')}</FormLabel>
                  <p className="break-keep text-xs text-muted-foreground">{t('recurringHint')}</p>
                </div>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="recurring-transaction-switch"
                  />
                </FormControl>
              </FormItem>
            )}
          />
        </div>

        <Separator />

        {/* 입력 요청("콕 찌르기") 알림 */}
        <div className="space-y-4">
          <h3 className="text-base font-semibold">{t('nudgeTitle')}</h3>

          <FormField
            control={form.control}
            name="recordRequest.enabled"
            render={({ field }) => (
              <FormItem className={SWITCH_ROW}>
                <div className="space-y-1">
                  <FormLabel className="text-sm">{t('enable')}</FormLabel>
                  <p className="break-keep text-xs text-muted-foreground">{t('nudgeHint')}</p>
                </div>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="record-request-switch"
                  />
                </FormControl>
              </FormItem>
            )}
          />
        </div>

        <Separator />

        {/* 공지 알림 — 어드민 공지 푸시(docs/pages/10-announcement-push.md) */}
        <div className="space-y-4">
          <h3 className="text-base font-semibold">{t('announcementTitle')}</h3>

          <FormField
            control={form.control}
            name="announcement.enabled"
            render={({ field }) => (
              <FormItem className={SWITCH_ROW}>
                <div className="space-y-1">
                  <FormLabel className="text-sm">{t('enable')}</FormLabel>
                  <p className="break-keep text-xs text-muted-foreground">
                    {t('announcementHint')}
                  </p>
                </div>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="announcement-switch"
                  />
                </FormControl>
              </FormItem>
            )}
          />
        </div>

        <Button type="submit" className="w-full" disabled={isSaving}>
          {isSaving ? t('saving') : t('save')}
        </Button>
      </form>
    </Form>
  );
}
