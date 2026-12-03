'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Check, FileText, MessageSquareText, Paperclip, Smartphone } from 'lucide-react';
import { Button } from '@uandi/ui';

/** 한 번에 받을 수 있는 첨부의 상한 — 안내 문구에 그대로 적는다 */
export type AttachLimits = { files: number; pdfs: number; pages: number };

type AttachGuideProps = {
  limits: AttachLimits;
  /** 파일 선택을 연다 */
  onAttach: () => void;
  disabled?: boolean;
};

const WAYS = ['capture', 'pdf', 'sms'] as const;
const WAY_ICON: Record<(typeof WAYS)[number], ReactNode> = {
  capture: <Smartphone aria-hidden />,
  pdf: <FileText aria-hidden />,
  sms: <MessageSquareText aria-hidden />,
};
const REASSURANCES = ['review', 'duplicate', 'transfer'] as const;

/**
 * 카드·계좌 내역을 넘기는 방법 세 가지와, 올리기 전에 드는 걱정에 대한 답.
 * 내용은 앱이 정한 문구다 — 받지 않는 형식을 된다고 말하지 않도록 모델에게 맡기지 않는다.
 */
export function AttachGuide({ limits, onAttach, disabled = false }: AttachGuideProps) {
  const t = useTranslations('cashbook.assistant.attachGuide');
  return (
    <aside
      data-testid="assistant-attach-guide"
      aria-label={t('title')}
      className="rounded-xl border border-border bg-card p-3"
    >
      <p className="text-sm font-semibold text-foreground">{t('title')}</p>

      <ol className="mt-3 space-y-3">
        {WAYS.map((way) => (
          <li key={way} className="flex items-start gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground [&_svg]:size-4">
              {WAY_ICON[way]}
            </span>
            <div className="min-w-0 break-keep">
              <p className="text-sm font-medium text-foreground">{t(`ways.${way}.title`)}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {t(`ways.${way}.description`)}
              </p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-3 rounded-lg bg-secondary/60 p-2.5">
        <p className="text-xs font-semibold text-foreground">{t('reassureTitle')}</p>
        <ul className="mt-1.5 space-y-1">
          {REASSURANCES.map((key) => (
            <li
              key={key}
              className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground break-keep"
            >
              <Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" />
              {t(`reassure.${key}`)}
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground break-keep">
        {t('limit', limits)}
      </p>

      <div className="mt-3 flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={disabled}
          onClick={onAttach}
          data-testid="assistant-attach-guide-action"
        >
          <Paperclip aria-hidden />
          {t('action')}
        </Button>
      </div>
    </aside>
  );
}
