'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { useAtomValue } from 'jotai';
import { toast } from 'sonner';
import { Header } from '@uandi/ui';
import { userAtom } from '@/stores/auth.store';
import {
  useNotificationSettings,
  useUpdateNotificationSettings,
} from '@/hooks/useNotificationSettings';
import { useFcmToken, type FcmEnableState } from '@/hooks/useFcmToken';
import {
  NotificationSettingsForm,
  type NotificationSettingsFormValues,
} from '@/components/cashbook/NotificationSettingsForm';
import { MascotLoader } from '@/components/MascotLoader';
import { BackButton } from '@/components/shell/BackButton';

type NotiT = ReturnType<typeof useTranslations<'cashbook.notifications'>>;
function reportFcmResult(result: FcmEnableState, t: NotiT) {
  if (result === 'denied') {
    toast.error(t('denied'));
  } else if (result === 'unsupported') {
    toast.error(t('unsupported'));
  } else if (result === 'error') {
    toast.error(t('registerFailed'));
  }
}

const DEFAULT_VALUES: NotificationSettingsFormValues = {
  inactivityReminder: {
    enabled: true,
  },
  weeklySummary: {
    enabled: true,
  },
  budgetWarning: {
    enabled: true,
    selfAlertInApp: true,
  },
  recurringTransaction: {
    enabled: true,
  },
  recordRequest: {
    enabled: true,
  },
  announcement: {
    enabled: true,
  },
};

/** 푸시로 나가는 알림이 하나라도 켜져 있는가 — 켜져 있으면 이 디바이스의 FCM 토큰을 등록한다 */
function hasAnyPushEnabled(values: NotificationSettingsFormValues): boolean {
  return (
    values.inactivityReminder.enabled ||
    values.weeklySummary.enabled ||
    values.budgetWarning.enabled ||
    values.recurringTransaction.enabled ||
    values.recordRequest.enabled ||
    values.announcement.enabled
  );
}

export default function NotificationSettingsPage() {
  const t = useTranslations('cashbook.notifications');
  const user = useAtomValue(userAtom);
  const uid = user?.uid ?? null;
  const coupleId = user?.coupleId ?? '';

  const { data: settings, isPending } = useNotificationSettings(uid);
  const updateMutation = useUpdateNotificationSettings(uid);
  const { enable: enableFcm } = useFcmToken();

  // 기존 사용자 문서에는 나중에 추가된 필드가 없을 수 있어 기본값(켜짐)으로 보정한다.
  const formValues: NotificationSettingsFormValues = settings
    ? {
        // 미입력 리마인더·주간 요약은 2026-12 추가(docs/pages/inner/cashbook-engagement-push.md).
        inactivityReminder: { enabled: settings.inactivityReminder?.enabled ?? true },
        weeklySummary: { enabled: settings.weeklySummary?.enabled ?? true },
        budgetWarning: {
          enabled: settings.budgetWarning.enabled,
          selfAlertInApp: settings.budgetWarning.selfAlertInApp ?? true,
        },
        recurringTransaction: { enabled: settings.recurringTransaction?.enabled ?? true },
        recordRequest: { enabled: settings.recordRequest?.enabled ?? true },
        // 공지 알림은 2026-11 추가(docs/pages/10-announcement-push.md).
        announcement: { enabled: settings.announcement?.enabled ?? true },
      }
    : DEFAULT_VALUES;

  const shouldAutoEnable = !!settings && hasAnyPushEnabled(formValues);

  // 저장 직후 settings refetch로 shouldAutoEnable이 다시 true가 될 때 onSave 쪽 enable과 중복
  // 호출되어 SW 등록 레이스가 나는 것을 막기 위해 mount 동안 1회만 트리거한다.
  const autoEnableTriggeredRef = useRef(false);

  // 다른 디바이스에서 이미 알림을 켠 사용자가 이 디바이스에서는 토큰이 등록되지 않은 채로
  // 사용하는 경우를 막기 위해, 권한이 이미 granted라면 진입 시 자동 등록한다.
  // 권한 다이얼로그는 항상 사용자 액션(저장 버튼)에서만 띄운다.
  useEffect(() => {
    if (autoEnableTriggeredRef.current) return;
    if (!shouldAutoEnable) return;
    if (typeof window === 'undefined') return;
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    autoEnableTriggeredRef.current = true;
    void enableFcm({ skipPermissionPrompt: true });
  }, [shouldAutoEnable, enableFcm]);

  if (isPending) return <MascotLoader fullScreen />;

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        title={t('title')}
        data-testid="notification-settings-header"
        leftSlot={<BackButton fallbackHref="/inner/cashbook/settings" />}
      />

      <main className="flex-1 max-w-md mx-auto w-full px-4 pt-4 pb-12">
        <NotificationSettingsForm
          defaultValues={formValues}
          onSave={(data) =>
            updateMutation.mutate(
              {
                coupleId,
                inactivityReminder: data.inactivityReminder,
                weeklySummary: data.weeklySummary,
                budgetWarning: data.budgetWarning,
                recurringTransaction: data.recurringTransaction,
                recordRequest: data.recordRequest,
                announcement: data.announcement,
              },
              {
                onSuccess: async () => {
                  if (hasAnyPushEnabled(data)) {
                    const result = await enableFcm();
                    reportFcmResult(result, t);
                  }
                },
              }
            )
          }
          isSaving={updateMutation.isPending}
        />
      </main>
    </div>
  );
}
