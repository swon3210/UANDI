'use client';

import { useTranslations } from 'next-intl';
import { useAtomValue } from 'jotai';
import { Header, Separator } from '@uandi/ui';
import { userAtom } from '@/stores/auth.store';
import {
  useCashbookDisplaySettings,
  useUpdateCashbookDisplaySettings,
  useCashbookOpacity,
} from '@/hooks/useCashbookDisplaySettings';
import { BackgroundImageUploader } from '@/components/cashbook/BackgroundImageUploader';
import { OpacitySlider } from '@/components/cashbook/OpacitySlider';
import { BackButton } from '@/components/shell/BackButton';
import { CASHBOOK_ROUTES } from '@/lib/cashbook-routes';

export default function CashbookBackgroundSettingsPage() {
  const t = useTranslations('cashbook.settings');
  const user = useAtomValue(userAtom);
  const uid = user?.uid ?? null;

  const { data: displaySettings } = useCashbookDisplaySettings(uid);
  const updateMutation = useUpdateCashbookDisplaySettings(uid);
  const [opacity, setOpacity] = useCashbookOpacity();

  return (
    <div className="flex min-h-screen flex-col" data-testid="background-settings-page">
      <Header
        title={t('backgroundLink')}
        leftSlot={<BackButton fallbackHref={CASHBOOK_ROUTES.settings} />}
      />

      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-20">
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground">{t('background')}</h2>
          {uid && (
            <BackgroundImageUploader
              userId={uid}
              currentImageUrl={displaySettings?.backgroundImageUrl ?? null}
              onUploaded={(url) => updateMutation.mutate({ backgroundImageUrl: url })}
              onRemoved={() => updateMutation.mutate({ backgroundImageUrl: null })}
            />
          )}
        </section>

        <Separator className="my-6" />

        <section className="space-y-3">
          <OpacitySlider value={opacity} onChange={setOpacity} />
        </section>
      </main>
    </div>
  );
}
