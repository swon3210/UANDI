'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { useAtomValue } from 'jotai';
import { overlay } from 'overlay-kit';
import { BellRing, Target, UserPlus } from 'lucide-react';
import { CoupleStatusCard, Sheet, SheetContent, SheetHeader, SheetTitle } from '@uandi/ui';
import splashMascot from '@uandi/ui/assets/mascot-splash.png';
import { userAtom } from '@/stores/auth.store';
import { useCoupleMembers } from '@/hooks/useCoupleMembers';
import { useReceivedNudges, useRespondToNudge } from '@/hooks/useReceivedNudge';
import { AnnualPlanPromptCard, type AnnualPlanPromptVariant } from './AnnualPlanPromptCard';
import { openInviteSheet } from './CoupleStatusSection';
import { DashboardNoticeStrip } from './DashboardNoticeStrip';
import { NudgeReceivedCard } from './NudgeReceivedCard';
import { noticeOverlay } from './notice-overlay';

export type PlanPromptNotice = {
  year: number;
  variant: AnnualPlanPromptVariant;
  progress?: { done: number; total: number };
  href: string;
  onDismiss: () => void;
};

type DashboardNoticesProps = {
  /** 올해 예산 권유. 보일 조건이 아니면 null */
  planPrompt: PlanPromptNotice | null;
};

type Notice = {
  key: string;
  icon: ReactNode;
  title: string;
  card: (done: () => void) => ReactNode;
};

/**
 * 대시보드 상단 알림 — 받은 입력 요청 → 예산 권유 → 짝꿍 초대 순으로 모아,
 * 가장 급한 한 건만 한 줄로 보여 주고 누르면 시트에서 카드 전체를 보여 준다.
 * 시트는 연 순간의 값으로 그려지므로(overlay-kit), 카드의 동작은 모두 시트를 먼저 닫는다.
 */
export function DashboardNotices({ planPrompt }: DashboardNoticesProps) {
  const t = useTranslations('dashboard');
  const user = useAtomValue(userAtom);
  const coupleId = user?.coupleId ?? null;
  const uid = user?.uid ?? null;

  // 카드는 가장 최근 한 건만 보여 주고, 응답은 쌓인 요청 전부에 한다
  const nudges = useReceivedNudges(coupleId, uid);
  const nudge = nudges[0] ?? null;
  const nudgeIds = nudges.map((n) => n.id);
  const { data: members } = useCoupleMembers(coupleId);
  const respond = useRespondToNudge(coupleId);

  if (!coupleId || !uid) return null;

  const waitingForPartner = Boolean(members) && !members?.some((m) => m.uid !== uid);
  const notices: Notice[] = [];

  if (nudge) {
    const partnerName =
      members?.find((m) => m.uid === nudge.fromUid)?.displayName?.trim() || t('partnerFallback');
    notices.push({
      key: 'nudge',
      icon: <BellRing size={16} aria-hidden />,
      title: t('nudge.title', { name: partnerName }),
      card: (done) => (
        <NudgeReceivedCard
          partnerName={partnerName}
          message={nudge.message}
          onAdd={() => {
            done();
            respond.mutate(
              { nudgeIds, status: 'seen' },
              { onSuccess: () => window.dispatchEvent(new Event('uandi:quick-add')) }
            );
          }}
          onDismiss={() => {
            done();
            respond.mutate({ nudgeIds, status: 'dismissed' });
          }}
        />
      ),
    });
  }

  if (planPrompt) {
    notices.push({
      key: 'plan',
      icon: <Target size={16} aria-hidden />,
      title: t(
        planPrompt.variant === 'resume' ? 'planPrompt.resumeTitle' : 'planPrompt.startTitle'
      ),
      card: (done) => (
        // 위저드로 이동하는 링크를 누르면 시트가 페이지를 따라가지 않게 닫는다
        <div onClick={(e) => (e.target as HTMLElement).closest('a') && done()}>
          <AnnualPlanPromptCard
            year={planPrompt.year}
            variant={planPrompt.variant}
            progress={planPrompt.progress}
            href={planPrompt.href}
            onDismiss={() => {
              done();
              planPrompt.onDismiss();
            }}
          />
        </div>
      ),
    });
  }

  if (waitingForPartner) {
    const displayName = user?.displayName ?? '';
    notices.push({
      key: 'invite',
      icon: <UserPlus size={16} aria-hidden />,
      title: t('couple.inviteTitle'),
      card: (done) => (
        <CoupleStatusCard
          state="invite"
          mascotSrc={splashMascot.src}
          onInvite={() => {
            done();
            openInviteSheet({ coupleId, uid, displayName });
          }}
        />
      ),
    });
  }

  if (notices.length === 0) return null;

  const [top, ...rest] = notices;

  const handleOpen = () => {
    noticeOverlay.sheetId = overlay.open(({ isOpen, close, unmount }) => {
      const done = () => {
        close();
        setTimeout(unmount, 300);
        noticeOverlay.sheetId = null;
      };
      // 버튼을 누르지 않고 시트를 닫아도(X·바깥 터치·뒤로가기) 콕 찌르기는 확인한 것으로 본다.
      // 열어 본 뒤에도 한 줄 알림이 남아 있으면 다시 눌러 [나중에]를 골라야만 지울 수 있었다(2026-12 문의).
      const dismissSheet = () => {
        done();
        if (nudgeIds.length > 0) respond.mutate({ nudgeIds, status: 'seen' });
      };
      return (
        <Sheet open={isOpen} onOpenChange={(open) => !open && dismissSheet()}>
          <SheetContent
            side="bottom"
            data-testid="dashboard-notice-sheet"
            className="max-h-[90vh] overflow-y-auto rounded-t-[20px]"
          >
            <SheetHeader>
              <SheetTitle>{t('notices.sheetTitle')}</SheetTitle>
            </SheetHeader>
            <div className="space-y-3 py-4">
              {notices.map((n) => (
                <div key={n.key}>{n.card(done)}</div>
              ))}
            </div>
          </SheetContent>
        </Sheet>
      );
    });
  };

  return (
    <DashboardNoticeStrip
      icon={top.icon}
      title={top.title}
      moreLabel={rest.length > 0 ? t('notices.more', { count: rest.length }) : undefined}
      onClick={handleOpen}
    />
  );
}
