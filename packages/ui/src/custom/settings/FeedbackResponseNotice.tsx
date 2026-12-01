'use client';

import { useTranslations } from 'use-intl';
import { cn } from '@uandi/ui/lib/utils';

export const FEEDBACK_RESPONSE_NOTICE_IMAGE = '/brand/emoticons/1-12-thinking.png';

export type FeedbackResponseNoticeProps = {
  /** 이모티콘 이미지 경로. 기본은 생각하는 말랑 */
  imageSrc?: string;
  className?: string;
};

/**
 * 의견 보내기 하단 안내 — 답장·처리는 대체로 주말에 한다는 것을 미리 알린다.
 * 폼 아래에 두어 "보냈는데 왜 답이 없지"를 줄이는 용도(docs/pages/07-feedback.md 「화면」).
 */
export function FeedbackResponseNotice({
  imageSrc = FEEDBACK_RESPONSE_NOTICE_IMAGE,
  className,
}: FeedbackResponseNoticeProps) {
  const t = useTranslations('ui.feedback.notice');
  return (
    <aside
      aria-label={t('aria')}
      data-testid="feedback-response-notice"
      className={cn(
        'flex items-center gap-3 rounded-xl border border-border bg-secondary/60 p-4',
        className
      )}
    >
      <img
        src={imageSrc}
        alt={t('imageAlt')}
        width={64}
        height={64}
        draggable={false}
        className="size-16 shrink-0 select-none object-contain"
      />
      <div className="min-w-0 space-y-1 break-keep">
        <p className="text-sm font-semibold text-foreground">{t('title')}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">{t('description')}</p>
      </div>
    </aside>
  );
}
