'use client';

import { useTranslations } from 'next-intl';
import { BellRing } from 'lucide-react';
import { ActionCard } from './ActionCard';
import type { ProposalStatus } from './assistant-types';

type NudgeProposalCardProps = {
  /** 받는 사람(짝꿍) 이름. 없으면 "짝꿍" */
  partnerName?: string;
  /** 짝꿍에게 갈 한 줄 */
  message: string;
  /** 마지막으로 보낸 뒤 다시 보낼 수 있을 때까지 남은 분. 0이면 지금 보낼 수 있다 */
  cooldownMinutes?: number;
  status: ProposalStatus;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * 말랑이가 짝꿍에게 콕 찌르기(가계부 입력 요청)를 보내기 전에 확인받는 카드.
 * 받는 사람과 갈 문구를 보여 주고, [보내기]를 눌러야 보낸다. 30분 안에 보낸 적이 있으면 버튼을 막는다.
 */
export function NudgeProposalCard({
  partnerName,
  message,
  cooldownMinutes = 0,
  status,
  onConfirm,
  onCancel,
}: NudgeProposalCardProps) {
  const t = useTranslations('cashbook.assistant.nudge');
  const name = partnerName || t('fallbackName');
  const coolingDown = cooldownMinutes > 0 && status === 'pending';

  return (
    <ActionCard
      testId="nudge-proposal-card"
      status={status}
      title={t('title', { name })}
      doneTitle={t('done', { name })}
      confirmLabel={t('confirm')}
      confirmDisabled={coolingDown}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
        >
          <BellRing size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p
            data-testid="nudge-proposal-message"
            className="rounded-lg bg-secondary/60 px-3 py-2 text-sm break-keep text-foreground"
          >
            {message}
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {coolingDown ? (
              <span data-testid="nudge-proposal-cooldown">
                {t('cooldown', { minutes: cooldownMinutes })}
              </span>
            ) : (
              t('hint', { name })
            )}
          </p>
        </div>
      </div>
    </ActionCard>
  );
}
