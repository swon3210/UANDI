'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { cn } from '../../lib/utils';
import { Button } from '../../components/button';
import { Skeleton } from '../../components/skeleton';

/** 한마디 최대 길이 (편집 UI에서 강제, 표시에선 line-clamp). */
export const COUPLE_MESSAGE_MAX = 30;

export type CoupleStatusPerson = {
  /** 표시 이름 */
  name: string;
  /** 한마디. 없으면 null → placeholder 표시 */
  message: string | null;
  /**
   * 마스코트 이미지 경로. 관례상 나 = 코랄, 짝꿍 = 세이지.
   * 소비 측이 `@uandi/ui/assets/mascot-couple-*.png` 에서 주입한다.
   */
  mascotSrc: string;
};

export type CoupleStatusCardProps =
  | { state: 'loading'; className?: string }
  | {
      /** 커플 미연결 — 짝꿍 초대 CTA */
      state: 'invite';
      /** 커플이 함께 있는 마스코트 (splash) 경로 */
      mascotSrc: string;
      onInvite: () => void;
      className?: string;
    }
  | {
      state: 'connected';
      /** 왼쪽 = 나 (코랄). 한마디를 쓰는 자리 */
      me: CoupleStatusPerson;
      /** 오른쪽 = 짝꿍 (세이지). 접속 상태 + 한마디를 보는 자리 */
      partner: CoupleStatusPerson;
      /** 짝꿍 접속 상태 */
      partnerPresence: 'online' | 'offline';
      /**
       * 이미 포맷된 상대시간 라벨. 예: '조금 전', '2시간 전'.
       * (dayjs().fromNow() 는 소비 측에서 계산 — 프리미티브는 순수 유지)
       */
      partnerLastSeenLabel?: string;
      /** 짝꿍이 한마디를 바꿨을 때 하이라이트 */
      hasUnreadPartnerMessage?: boolean;
      /** 내 말풍선/마스코트 탭 → 편집 시트 열기 (overlay-kit 는 소비 측) */
      onEditMyMessage: () => void;
      className?: string;
    };

/** 커플 카드 행에 들어가는 마스코트 크기(px). 대시보드 상단 부피를 줄이려 작게 유지. */
const MASCOT_SIZE = 32;
/** 짝꿍 초대(미연결) 상태에서만 쓰는 큰 마스코트 크기(px). */
const INVITE_MASCOT_SIZE = 96;

/** 카드 외곽 — 우리집 톤(코랄→세이지) 그라데이션 */
function CardShell({
  className,
  children,
  testId,
}: {
  className?: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className={cn(
        'rounded-2xl border bg-gradient-to-br from-coral-50 to-sage-50 px-3 py-2 shadow-sm',
        className
      )}
    >
      {children}
    </div>
  );
}

/** 한마디 말풍선 (코랄=나 / 세이지=짝꿍 톤) */
function MessageBubble({
  tone,
  message,
  placeholder,
  as = 'div',
  onClick,
  testId,
}: {
  tone: 'coral' | 'sage';
  message: string | null;
  placeholder: string;
  as?: 'div' | 'button';
  onClick?: () => void;
  testId?: string;
}) {
  const t = useTranslations('ui.couple');
  const isEmpty = message == null || message.trim() === '';
  const content = <span className="line-clamp-1 break-all">{isEmpty ? placeholder : message}</span>;
  const base = cn(
    'inline-block max-w-[10rem] rounded-2xl px-2.5 py-1 text-center text-xs leading-snug',
    tone === 'coral' ? 'bg-coral-100 text-coral-900' : 'bg-sage-100 text-sage-700',
    isEmpty && 'border border-dashed bg-transparent italic text-muted-foreground'
  );

  if (as === 'button') {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={t('editMessageAria')}
        data-testid={testId}
        className={cn(
          base,
          'transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
        )}
      >
        {content}
      </button>
    );
  }
  return (
    <div className={base} data-testid={testId}>
      {content}
    </div>
  );
}

function Mascot({
  src,
  name,
  dimmed,
  size = MASCOT_SIZE,
}: {
  src: string;
  name: string;
  dimmed?: boolean;
  size?: number;
}) {
  const t = useTranslations('ui.couple');
  return (
    <img
      src={src}
      alt={t('mascotAlt', { name })}
      width={size}
      height={size}
      draggable={false}
      className={cn('select-none object-contain transition-all', dimmed && 'opacity-60 grayscale')}
      style={{ width: size, height: size }}
    />
  );
}

/**
 * 대시보드 최상단 "커플 카드" — 무상태 프레젠테이션.
 *
 * 대시보드 상단 부피를 줄이려 가로 2줄로 눕힌 컴팩트 레이아웃이다. 위 행(짝꿍·세이지)은
 * 접속 상태와 한마디를 **보는** 자리, 아래 행(나·코랄)은 한마디를 **쓰는** 자리다.
 * 데이터 조회·상대시간 포맷·편집 오버레이는 모두 소비 측이 담당하고,
 * 이 컴포넌트는 props 로 받은 값만 렌더한다.
 */
export function CoupleStatusCard(props: CoupleStatusCardProps) {
  const t = useTranslations('ui.couple');
  if (props.state === 'loading') {
    return (
      <CardShell className={props.className} testId="couple-status-loading">
        <div className="flex flex-col divide-y divide-border">
          {[0, 1].map((i) => (
            <div key={i} className={cn('flex items-center gap-2.5', i === 0 ? 'pb-1.5' : 'pt-1.5')}>
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="flex flex-col gap-1">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-2.5 w-10" />
              </div>
              <Skeleton className="ml-auto h-6 w-24 rounded-2xl" />
            </div>
          ))}
        </div>
      </CardShell>
    );
  }

  if (props.state === 'invite') {
    return (
      <CardShell className={props.className} testId="couple-status-invite">
        <div className="flex flex-col items-center gap-2 py-2 text-center">
          <Mascot src={props.mascotSrc} name={t('ourCouple')} size={INVITE_MASCOT_SIZE} />
          <p className="text-base font-semibold text-foreground">{t('inviteTitle')}</p>
          <p className="text-sm text-muted-foreground">{t('inviteDescription')}</p>
          <Button className="mt-2" onClick={props.onInvite}>
            {t('inviteButton')}
          </Button>
        </div>
      </CardShell>
    );
  }

  const { me, partner, partnerPresence, partnerLastSeenLabel, hasUnreadPartnerMessage } = props;
  const isOnline = partnerPresence === 'online';

  return (
    <CardShell className={props.className} testId="couple-status-card">
      <div className="flex flex-col divide-y divide-border">
        {/* 짝꿍 (세이지) 행 — 접속 상태 + 한마디를 보는 자리 */}
        <div className="flex items-center gap-2.5 pb-1.5">
          <div className="relative shrink-0">
            <Mascot src={partner.mascotSrc} name={partner.name} dimmed={!isOnline} />
            {/* 접속 점 */}
            <span
              className={cn(
                'absolute -right-0.5 -top-0.5 size-2.5 rounded-full ring-2 ring-white',
                isOnline ? 'bg-sage-400' : 'bg-muted-foreground'
              )}
            >
              <span className="sr-only">{isOnline ? t('online') : t('offline')}</span>
            </span>
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-foreground">{partner.name}</p>
            <p className="text-[11px] leading-tight">
              {isOnline ? (
                <span className="font-medium text-sage-600">{t('online')}</span>
              ) : (
                <span className="text-muted-foreground">
                  {partnerLastSeenLabel
                    ? t('lastSeen', { time: partnerLastSeenLabel })
                    : t('offline')}
                </span>
              )}
            </p>
          </div>
          <div className="relative ml-auto shrink-0">
            {hasUnreadPartnerMessage ? (
              <span className="absolute -top-2 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-coral-400 px-2 py-0.5 text-[10px] font-medium text-white shadow-sm">
                {t('newMessage')}
              </span>
            ) : null}
            <MessageBubble tone="sage" message={partner.message} placeholder={t('partnerEmpty')} />
          </div>
        </div>

        {/* 나 (코랄) 행 — 한마디를 쓰는 자리 */}
        <div className="flex items-center gap-2.5 pt-1.5">
          <div className="shrink-0">
            <Mascot src={me.mascotSrc} name={me.name} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-foreground">{me.name}</p>
            <p className="text-[11px] leading-tight text-muted-foreground">{t('tapToEdit')}</p>
          </div>
          <div className="ml-auto shrink-0">
            <MessageBubble
              tone="coral"
              message={me.message}
              placeholder={t('myEmpty')}
              as="button"
              onClick={props.onEditMyMessage}
              testId="couple-message-edit"
            />
          </div>
        </div>
      </div>
    </CardShell>
  );
}
