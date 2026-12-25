'use client';

import { useState } from 'react';
import { Provider as JotaiProvider } from 'jotai';
import { QueryClientProvider } from '@tanstack/react-query';
import { OverlayProvider } from 'overlay-kit';
import { Toaster, TooltipProvider } from '@uandi/ui';
import { createQueryClient } from '@/lib/query-client';
import { AuthInit } from '@/components/AuthInit';
import { SessionSnapshotSync } from '@/components/SessionSnapshotSync';
import { FcmForegroundListener } from '@/components/FcmForegroundListener';
import { NativeFcmBridge } from '@/components/NativeFcmBridge';
import { NativeSafeAreaFix } from '@/components/NativeSafeAreaFix';
import { KeyboardInsetSync } from '@/components/KeyboardInsetSync';
import { QuickAddBridge } from '@/components/QuickAddBridge';
import { CashbookLiveSync } from '@/components/CashbookLiveSync';
import { OverlayBackButtonHandler } from '@/components/OverlayBackButtonHandler';
import { NavigationTracker } from '@/components/NavigationTracker';
import { AnalyticsTracker } from '@/components/AnalyticsTracker';
import { ClientPlatformTracker } from '@/components/ClientPlatformTracker';
import { AppClientCookieSync } from '@/components/AppClientCookieSync';
import { CurrencyScope } from '@/components/CurrencyScope';
import { PreviewAccessGuard } from '@/components/PreviewAccessGuard';

type ProvidersProps = {
  children: React.ReactNode;
  /** 프리뷰 테스터 입장이 켜져 있는가(서버가 환경변수로 판단) — docs/pages/08-get-app.md */
  previewAccess?: boolean;
};

export function Providers({ children, previewAccess = false }: ProvidersProps) {
  const [queryClient] = useState(() => createQueryClient());

  return (
    <JotaiProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={150}>
          <OverlayProvider>
            <AuthInit />
            <SessionSnapshotSync />
            <FcmForegroundListener />
            <NativeFcmBridge />
            <NativeSafeAreaFix />
            <KeyboardInsetSync />
            <QuickAddBridge />
            <CashbookLiveSync />
            <OverlayBackButtonHandler />
            <NavigationTracker />
            <AnalyticsTracker />
            <ClientPlatformTracker />
            <AppClientCookieSync />
            {previewAccess && <PreviewAccessGuard />}
            <CurrencyScope>{children}</CurrencyScope>
            <Toaster />
          </OverlayProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </JotaiProvider>
  );
}
