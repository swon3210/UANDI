'use client';

import { useTranslations } from 'next-intl';
import { ArrowRight, Compass, Search } from 'lucide-react';
import { Badge, Button } from '@uandi/ui';

type NavigationCardProps = {
  /** 이동할 페이지 이름 (예: "내역") */
  pageLabel: string;
  /** 붙는 조건 (예: ["2026년 12월", "지출", "식비"]) */
  details?: string[];
  /**
   * - go: 화면을 열어 달라는 말에 바로 이동한 뒤 대화에 남는 카드
   * - details: 데이터로 답한 뒤 붙는 "자세히 보기" 카드. 누르기 전에는 이동하지 않는다
   */
  variant?: 'go' | 'details';
  onGo: () => void;
};

/**
 * 페이지 이동 카드.
 * - go: 말랑이는 답과 함께 바로 이동하고, 이 카드는 대화에 남아 돌아왔을 때 같은 조건으로 다시 갈 수 있게 한다.
 * - details: 말랑이가 데이터를 읽고 답한 뒤, 답의 근거가 된 화면을 같은 조건으로 열 수 있게 한다.
 */
export function NavigationCard({
  pageLabel,
  details = [],
  variant = 'go',
  onGo,
}: NavigationCardProps) {
  const t = useTranslations('cashbook.assistant.navigation');
  const isDetails = variant === 'details';
  const Icon = isDetails ? Search : Compass;
  return (
    <section
      data-testid="navigation-card"
      data-variant={variant}
      className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
    >
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
      >
        <Icon size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-muted-foreground">
          {isDetails ? t('detailsEyebrow') : t('eyebrow')}
        </p>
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
        {isDetails ? t('detailsGo') : t('go')}
        <ArrowRight aria-hidden />
      </Button>
    </section>
  );
}
