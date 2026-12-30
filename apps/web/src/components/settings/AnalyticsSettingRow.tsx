'use client';

import { ChartNoAxesColumn } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Switch } from '@uandi/ui';

export type AnalyticsSettingRowProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** 설정 첫 화면의 "이용 기록 보내기" 행. 기본은 꺼짐(docs/09-analytics.md 「동의」). */
export function AnalyticsSettingRow({ checked, onChange }: AnalyticsSettingRowProps) {
  const t = useTranslations('settings.analytics');

  return (
    <div
      data-testid="settings-analytics"
      className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex min-w-0 items-center gap-3">
        <ChartNoAxesColumn size={20} className="shrink-0 text-muted-foreground" />
        <div className="flex min-w-0 flex-col">
          <span className="text-sm font-medium">{t('label')}</span>
          <span className="break-keep text-xs text-muted-foreground">{t('description')}</span>
        </div>
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        aria-label={t('label')}
        data-testid="settings-analytics-switch"
      />
    </div>
  );
}
