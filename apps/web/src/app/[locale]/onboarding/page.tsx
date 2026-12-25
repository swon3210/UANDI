'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useAtomValue, useSetAtom } from 'jotai';
import { Loader2, ChevronLeft, Home, Mail } from 'lucide-react';
import { MascotLoader } from '@/components/MascotLoader';
import { DeleteAccountButton } from '@/components/settings/DeleteAccountButton';
import { useCopyToClipboard } from '@uidotdev/usehooks';
import { overlay } from 'overlay-kit';
import type { CurrencyCode } from '@uandi/cashbook-core';
import {
  Button,
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
  Logo,
  OnboardingChoiceCard,
  InviteCodePanel,
  InviteCodeHint,
  CoupleConnectedState,
  CurrencyPickerSheet,
  Sheet,
} from '@uandi/ui';
import type { InviteCodeHintStatus } from '@uandi/ui';
import coralMascot from '@uandi/ui/assets/mascot-couple-coral.png';
import sageMascot from '@uandi/ui/assets/mascot-couple-sage.png';
import { userAtom, authStatusAtom } from '@/stores/auth.store';
import { setAuthCookie } from '@/lib/auth-cookie';
import { signOut } from '@/lib/firebase/auth';
import { trackEvent } from '@/lib/analytics';
import { consumePendingInviteCode } from '@/lib/invite-code';
import { shareInviteLink } from '@/lib/share-invite';
import {
  createCouple,
  joinCoupleByInviteCode,
  previewInviteCode,
  subscribeToCouple,
} from '@/services/couple';
import { getUserDocumentWithRetry } from '@/services/user';

type Step = 'select' | 'create_pending' | 'join' | 'connected';

/** joinCoupleByInviteCode 가 던지는 에러 코드 → onboarding.errors 메시지 키 */
const JOIN_ERROR_CODES = [
  'INVITE_CODE_NOT_FOUND',
  'INVITE_CODE_EXPIRED',
  'COUPLE_ALREADY_FULL',
  'CANNOT_JOIN_OWN_COUPLE',
] as const;
type JoinErrorCode = (typeof JOIN_ERROR_CODES)[number];
const isJoinErrorCode = (code: string): code is JoinErrorCode =>
  (JOIN_ERROR_CODES as readonly string[]).includes(code);

export default function OnboardingPage() {
  const router = useRouter();
  const t = useTranslations('onboarding');
  const locale = useLocale();
  const PARTNER_FALLBACK_NAME = t('partnerFallback');
  const shareLabels = {
    title: t('share.title'),
    copied: t('share.copied'),
  };
  const authStatus = useAtomValue(authStatusAtom);
  const user = useAtomValue(userAtom);
  const setUser = useSetAtom(userAtom);

  const [step, setStep] = useState<Step>('select');
  const [isLoading, setIsLoading] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [coupleId, setCoupleId] = useState('');
  const [otpValue, setOtpValue] = useState('');
  const [joinError, setJoinError] = useState('');
  const [hint, setHint] = useState<{ status: InviteCodeHintStatus; inviterName: string | null }>({
    status: 'idle',
    inviterName: null,
  });
  const [partnerName, setPartnerName] = useState(PARTNER_FALLBACK_NAME);
  const [, copyToClipboard] = useCopyToClipboard();
  const [copied, setCopied] = useState(false);
  // 미리보기 요청 순서 보장 — 느린 응답이 최신 입력을 덮어쓰지 않게
  const previewSeqRef = useRef(0);
  // 초대 링크 코드는 한 번만 자동 적용
  const pendingAppliedRef = useRef(false);
  // enterApp이 목적지(지난 내역 가져오기)로 보내는 중이면 라우트 보호가 '/'로 가로채지 않게 한다
  const leavingRef = useRef(false);

  // 라우트 보호
  useEffect(() => {
    if (authStatus === 'unauthenticated') router.replace('/');
    if (authStatus === 'authenticated_with_couple' && !leavingRef.current) router.replace('/');
  }, [authStatus, router]);

  /** 6자리가 채워지면 초대한 사람 미리보기를 조회한다 (입력 핸들러에서 직접 호출) */
  const runPreview = async (code: string) => {
    if (!user) return;
    const seq = ++previewSeqRef.current;
    setHint({ status: 'loading', inviterName: null });
    try {
      const preview = await previewInviteCode(code, user.uid);
      if (seq !== previewSeqRef.current) return;
      setHint(
        preview
          ? { status: 'found', inviterName: preview.inviterName }
          : { status: 'unavailable', inviterName: null }
      );
    } catch {
      if (seq === previewSeqRef.current) setHint({ status: 'unavailable', inviterName: null });
    }
  };

  // 초대 링크(/invite/{code})로 들어온 경우 — 저장된 코드(외부 시스템)를 한 번 읽어 입력 화면을 바로 연다
  useEffect(() => {
    if (authStatus !== 'authenticated_no_couple' || pendingAppliedRef.current) return;
    pendingAppliedRef.current = true;
    const code = consumePendingInviteCode();
    if (!code) return;
    setStep('join');
    setOtpValue(code);
    void runPreview(code);
    // runPreview는 user만 참조하며 user는 authStatus와 함께 확정된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authStatus]);

  // 상대방이 합류하면(Firestore 리스너) 연결 완료 화면으로
  useEffect(() => {
    if (step !== 'create_pending' || !coupleId || !user) return;

    let cancelled = false;
    const unsubscribe = subscribeToCouple(coupleId, async (couple) => {
      if (couple.memberUids.length < 2) return;
      unsubscribe();
      const partnerUid = couple.memberUids.find((uid) => uid !== user.uid);
      const partner = partnerUid ? await getUserDocumentWithRetry(partnerUid) : null;
      if (cancelled) return;
      setPartnerName(partner?.displayName?.trim() || PARTNER_FALLBACK_NAME);
      setConnectedAs('creator');
      setStep('connected');
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [step, coupleId, user]);

  /**
   * 앱으로 진입 — 쿠키와 userAtom을 커플 연결 상태로 맞추고(새로고침 불필요) 이동한다.
   * 공간을 만든 사람은 지난 내역 가져오기(건너뛰기 가능)로, 코드로 합류한 사람은 대시보드로 바로.
   * 같은 통장·카드 내역을 둘이 올리면 중복되기 쉬워 가져오기는 한 사람만 거친다(docs/pages/01-onboarding.md).
   */
  const enterApp = (targetCoupleId: string, destination: 'import' | 'dashboard') => {
    if (!user) return;
    leavingRef.current = true;
    setAuthCookie('with_couple');
    setUser({ ...user, coupleId: targetCoupleId });
    router.replace(
      destination === 'import' ? '/inner/cashbook/import?onboarding=1' : '/inner/cashbook'
    );
  };
  // 연결 완료 화면에 어떻게 도달했는지 — 코드를 보여 준 쪽(만든 사람)인지, 코드를 넣은 쪽(합류자)인지
  const [connectedAs, setConnectedAs] = useState<'creator' | 'joiner'>('creator');

  // 커플이 생긴 직후(가져오기 화면으로 넘어가는 중)에는 문구 없는 스피너 대신 마스코트 + 안내
  if (authStatus === 'authenticated_with_couple') {
    return <MascotLoader fullScreen caption={t('preparing')} />;
  }
  if (authStatus === 'loading' || authStatus === 'unauthenticated') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" size={32} />
      </div>
    );
  }

  // ── 단계 1: 선택 화면 ──────────────────────────────────────────
  if (step === 'select') {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4">
        <Logo variant="full" className="mb-2 h-10 w-auto" />
        <p className="mb-10 text-muted-foreground">{t('tagline')}</p>
        <div className="flex w-full max-w-sm flex-col gap-3">
          <OnboardingChoiceCard
            icon={<Home size={22} />}
            title={t('create.title')}
            description={t('create.description')}
            ariaLabel={t('create.ariaLabel')}
            testId="choice-create"
            onClick={() => {
              if (!user || isLoading) return;
              const create = async (currency: CurrencyCode) => {
                setIsLoading(true);
                try {
                  const result = await createCouple(user.uid, user.displayName, currency);
                  trackEvent('couple_created');
                  setInviteCode(result.inviteCode);
                  setCoupleId(result.coupleId);
                  setStep('create_pending');
                } finally {
                  setIsLoading(false);
                }
              };
              // 한국어 화면은 원화로 바로 만든다(다른 통화는 내역을 넣기 전 가계부 설정에서 바꾼다).
              // 그 외 언어는 가계부 통화를 먼저 고른다 — docs/11-multi-currency.md
              if (locale === 'ko') {
                void create('KRW');
                return;
              }
              overlay.open(({ isOpen, close, unmount }) => {
                const dismiss = () => {
                  close();
                  setTimeout(unmount, 300);
                };
                return (
                  <Sheet open={isOpen} onOpenChange={(open) => !open && dismiss()}>
                    <CurrencyPickerSheet
                      initialCurrency="USD"
                      onConfirm={(currency) => {
                        dismiss();
                        void create(currency);
                      }}
                    />
                  </Sheet>
                );
              });
            }}
          />
          <OnboardingChoiceCard
            icon={<Mail size={22} />}
            title={t('join.title')}
            description={t('join.description')}
            ariaLabel={t('join.ariaLabel')}
            testId="choice-join"
            onClick={() => setStep('join')}
          />
        </div>
        {isLoading ? (
          <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="animate-spin" size={14} />
            {t('create.creating')}
          </p>
        ) : null}
        {/* 커플 연결 전에도 계정을 정리할 수 있게 — 다른 계정으로 바꾸거나(로그아웃) 탈퇴한다.
            탈퇴가 중간에 실패해 users 문서만 지워진 계정은 여기로 오므로 탈퇴 진입이 꼭 필요하다. */}
        <div className="mt-12 flex items-center gap-1 text-sm text-muted-foreground">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            data-testid="onboarding-sign-out"
            onClick={async () => {
              await signOut();
              router.replace('/');
            }}
          >
            {t('signOut')}
          </Button>
          <span aria-hidden>·</span>
          <DeleteAccountButton data-testid="onboarding-delete-account" />
        </div>
      </main>
    );
  }

  // ── 단계 2A: 초대 코드 표시 ────────────────────────────────────
  if (step === 'create_pending') {
    const handleCopy = async () => {
      await copyToClipboard(inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    };

    return (
      <main className="flex min-h-screen flex-col px-4 pt-4">
        <button
          className="mb-8 flex items-center gap-1 text-sm text-muted-foreground"
          onClick={() => setStep('select')}
        >
          <ChevronLeft size={16} />
          {t('back')}
        </button>
        <div className="flex flex-1 flex-col items-center justify-center">
          <h2 className="mb-2 text-xl font-semibold">{t('invite.title')}</h2>
          <p className="mb-8 text-center text-sm text-muted-foreground">
            {t('invite.description')}
          </p>
          <InviteCodePanel
            code={inviteCode}
            copied={copied}
            onCopy={handleCopy}
            onShare={() =>
              shareInviteLink(inviteCode, copyToClipboard, {
                ...shareLabels,
                text: t('share.text', { code: inviteCode }),
              })
            }
            onStart={() => enterApp(coupleId, 'import')}
            className="w-full"
          />
        </div>
      </main>
    );
  }

  // ── 단계 3: 연결 완료 ─────────────────────────────────────────
  if (step === 'connected') {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4">
        <CoupleConnectedState
          partnerName={partnerName}
          myMascotSrc={coralMascot.src}
          partnerMascotSrc={sageMascot.src}
          onStart={() => enterApp(coupleId, connectedAs === 'joiner' ? 'dashboard' : 'import')}
        />
      </main>
    );
  }

  // ── 단계 2B: 초대 코드 입력 ────────────────────────────────────
  const handleJoin = async () => {
    if (!user || otpValue.length < 6) return;
    setIsLoading(true);
    setJoinError('');
    try {
      const result = await joinCoupleByInviteCode(user.uid, otpValue);
      trackEvent('couple_joined');
      setCoupleId(result.coupleId);
      const partner = await getUserDocumentWithRetry(result.partnerUid);
      setPartnerName(partner?.displayName?.trim() || PARTNER_FALLBACK_NAME);
      setConnectedAs('joiner');
      setStep('connected');
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UNKNOWN';
      setJoinError(t(`errors.${isJoinErrorCode(code) ? code : 'unknown'}`));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col px-4 pt-4">
      <button
        className="mb-8 flex items-center gap-1 text-sm text-muted-foreground"
        onClick={() => {
          previewSeqRef.current += 1;
          setStep('select');
          setOtpValue('');
          setJoinError('');
          setHint({ status: 'idle', inviterName: null });
        }}
      >
        <ChevronLeft size={16} />
        {t('back')}
      </button>
      <div className="flex flex-1 flex-col items-center justify-center">
        <h2 className="mb-8 text-xl font-semibold">{t('join.enterCode')}</h2>
        <InputOTP
          maxLength={6}
          // input-otp 기본값은 inputMode="numeric"이라 모바일에서 숫자 키패드만 뜬다.
          // 초대 코드는 영숫자(A-Z0-9)이므로 텍스트 키보드 + 영숫자 패턴으로 명시한다.
          inputMode="text"
          pattern="^[a-zA-Z0-9]+$"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={otpValue}
          onChange={(val) => {
            const next = val.toUpperCase();
            setOtpValue(next);
            setJoinError('');
            if (next.length === 6) {
              void runPreview(next);
            } else {
              previewSeqRef.current += 1;
              setHint({ status: 'idle', inviterName: null });
            }
          }}
        >
          <InputOTPGroup>
            <InputOTPSlot index={0} />
            <InputOTPSlot index={1} />
            <InputOTPSlot index={2} />
            <InputOTPSlot index={3} />
            <InputOTPSlot index={4} />
            <InputOTPSlot index={5} />
          </InputOTPGroup>
        </InputOTP>
        <InviteCodeHint status={hint.status} inviterName={hint.inviterName} className="mt-3" />
        {joinError && (
          <p role="alert" data-testid="join-error" className="mt-3 text-sm text-destructive">
            {joinError}
          </p>
        )}
        <Button
          className="mt-8 w-full max-w-sm"
          onClick={handleJoin}
          disabled={otpValue.length < 6 || isLoading}
        >
          {isLoading ? <Loader2 className="animate-spin" size={16} /> : null}
          {t('join.connect')}
        </Button>
      </div>
    </main>
  );
}
