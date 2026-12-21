'use client';

import { useTranslations } from 'next-intl';
import { ChevronRight } from 'lucide-react';
import { Button } from '@uandi/ui';
import { MallangAvatar } from '@/components/cashbook/assistant/MallangAvatar';

type ForecastAskAssistantProps = {
  onClick: () => void;
};

/**
 * 현금흐름 화면 아래의 말랑이 입구 — 계획을 말로 넣을 수 있다고 알려 주고 말랑이 대화로 보낸다.
 * 명세: docs/pages/inner/cashbook-forecast.md 「현금흐름 화면의 입구」
 */
export function ForecastAskAssistant({ onClick }: ForecastAskAssistantProps) {
  const t = useTranslations('cashbook.forecast.askAssistant');
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      data-testid="forecast-ask-assistant"
      className="h-auto w-full justify-start gap-3 rounded-xl bg-card p-3 text-left whitespace-normal"
    >
      <MallangAvatar mood="curious" size={36} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">{t('label')}</span>
        <span className="block text-xs break-keep text-muted-foreground">{t('hint')}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden />
    </Button>
  );
}
