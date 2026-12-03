'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAtomValue } from 'jotai';
import { toast } from 'sonner';
import { CASHBOOK_ROUTES } from '@/lib/cashbook-routes';
import { userAtom } from '@/stores/auth.store';

/**
 * 가계부 "추가" 신호(`uandi:quick-add`)를 받아 말랑이 대화 페이지로 보낸다.
 *
 * 신호는 가계부 + 버튼(CashbookFab), 온보딩 투어의 "첫 내역 적기", 콕 찌르기 카드의 "기록하기",
 * 그리고 WebView를 감싼 모바일 앱이 주입하는 `window.dispatchEvent(new Event('uandi:quick-add'))`가 보낸다.
 * 예전에는 여기서 빠른 추가 시트를 열었다 — 지금은 대화가 그 자리를 대신한다
 * (docs/pages/inner/cashbook-assistant.md 「교체 범위」).
 */
export function QuickAddBridge(): null {
  const t = useTranslations('cashbook.quickAdd');
  const router = useRouter();
  const user = useAtomValue(userAtom);
  const coupleId = user?.coupleId ?? null;

  useEffect(() => {
    const handler = () => {
      if (!coupleId) {
        toast.info(t('signInFirst'));
        return;
      }
      // 이미 대화 화면이면 그대로 둔다(기록을 한 번 더 쌓지 않는다)
      if (window.location.pathname === CASHBOOK_ROUTES.assistant) return;
      router.push(CASHBOOK_ROUTES.assistant);
    };

    window.addEventListener('uandi:quick-add', handler);
    return () => window.removeEventListener('uandi:quick-add', handler);
  }, [coupleId, router, t]);

  return null;
}
