'use client';

import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { respondToNudges, subscribeToReceivedNudges } from '@/services/nudge';
import type { Nudge, NudgeStatus } from '@/types';

/**
 * 짝꿍이 나에게 보낸 `pending` 콕 찌르기를 최신순으로 실시간 구독한다
 * (Firestore onSnapshot = 외부 시스템 구독). 없으면 빈 배열.
 * 응답(seen/dismissed)하면 구독이 비워 주므로 별도 상태 관리가 필요 없다.
 */
export function useReceivedNudges(coupleId: string | null, uid: string | null): Nudge[] {
  const [nudges, setNudges] = useState<Nudge[]>([]);

  useEffect(() => {
    if (!coupleId || !uid) return;
    return subscribeToReceivedNudges(coupleId, uid, setNudges);
  }, [coupleId, uid]);

  return nudges;
}

/** 받은 콕 찌르기들에 한꺼번에 응답(seen / dismissed)한다. */
export function useRespondToNudge(coupleId: string | null) {
  const t = useTranslations('dashboard.nudge');
  return useMutation({
    mutationFn: ({
      nudgeIds,
      status,
    }: {
      nudgeIds: string[];
      status: Exclude<NudgeStatus, 'pending'>;
    }) => respondToNudges(coupleId!, nudgeIds, status),
    onError: () => {
      toast.error(t('respondError'));
    },
  });
}
