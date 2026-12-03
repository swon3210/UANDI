'use client';

import { useTranslations } from 'next-intl';
import { ArrowRight, Compass } from 'lucide-react';
import { Badge, Button } from '@uandi/ui';

type NavigationCardProps = {
  /** 이동할 페이지 이름 (예: "내역") */
  pageLabel: string;
  /** 붙는 조건 (예: ["2026년 12월", "지출", "식비"]) */
  details?: string[];
  onGo: () => void;
};

/**
 * 페이지 이동 카드. 말랑이는 답과 함께 바로 이동하고, 이 카드는 대화에 남아
 * 돌아왔을 때 같은 조건으로 다시 갈 수 있게 한다.
 */
export function NavigationCard({ pageLabel, details = [], onGo }: NavigationCardProps) {
  const t = useTranslations('cashbook.assistant.navigation');
  return (
    <section
      data-testid="navigation-card"
      className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
    >
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
      >
        <Compass size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-muted-foreground">{t('eyebrow')}</p>
        <h3 className="truncate text-sm font-semibold text-foreground">{pageLabel}</h3>
        {details.length > 0 && (
          <ul className="mt-1.5 flex flex-wrap gap-1">
            {details.map((detail) => (
              <li key={detail}>
                <Badge variant="secondary" className="font-normal">
                  {detail}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0 gap-1"
        onClick={onGo}
        data-testid="navigation-card-go"
      >
        {t('go')}
        <ArrowRight aria-hidden />
      </Button>
    </section>
  );
}
