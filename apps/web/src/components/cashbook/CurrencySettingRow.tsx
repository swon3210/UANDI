'use client';

import { useLocale, useTranslations } from 'next-intl';
import { overlay } from 'overlay-kit';
import { toast } from 'sonner';
import { ChevronRight } from 'lucide-react';
import { currencyName, type CurrencyCode } from '@uandi/cashbook-core';
import { Button, CurrencyPickerSheet, Sheet } from '@uandi/ui';
import { useCurrency, useUpdateCoupleCurrency } from '@/hooks/useCurrency';
import { useHasAnyEntries } from '@/hooks/useHasAnyEntries';

/**
 * 가계부 설정의 "통화" 행 (docs/11-multi-currency.md).
 * 내역이 하나라도 있으면 잠근다 — 기록 중간에 통화가 바뀌면 12,000원이 $12,000으로 보인다.
 * 내역 여부를 아직 모를 때도 잠가 둔다.
 */
export function CurrencySettingRow({ coupleId }: { coupleId: string | null }) {
  const t = useTranslations('cashbook.settings');
  const locale = useLocale() === 'en' ? 'en' : 'ko';
  const currency = useCurrency();
  const { data: hasEntries } = useHasAnyEntries(coupleId);
  const updateCurrency = useUpdateCoupleCurrency(coupleId);
  const locked = hasEntries !== false;

  const openPicker = () => {
    overlay.open(({ isOpen, close, unmount }) => {
      const dismiss = () => {
        close();
        setTimeout(unmount, 300);
      };
      const handleConfirm = async (next: CurrencyCode) => {
        if (next === currency) return dismiss();
        try {
          await updateCurrency.mutateAsync(next);
          toast.success(t('currencyChanged', { currency: next }));
          dismiss();
        } catch (e) {
          console.error('[CurrencySettingRow] currency update failed:', e);
          toast.error(t('currencyFailed'));
        }
      };
      return (
        <Sheet open={isOpen} onOpenChange={(open) => !open && dismiss()}>
          <CurrencyPickerSheet initialCurrency={currency} onConfirm={handleConfirm} />
        </Sheet>
      );
    });
  };

  return (
    <div className="space-y-1">
      <Button
        type="button"
        variant="outline"
        data-testid="currency-setting-row"
        disabled={locked}
        onClick={openPicker}
        className="h-auto w-full justify-between rounded-xl bg-card p-4 text-sm font-medium"
      >
        {t('currency')}
        <span className="flex items-center gap-1 font-normal text-muted-foreground">
          {currencyName(currency, locale)} · {currency}
          <ChevronRight size={18} />
        </span>
      </Button>
      {hasEntries ? (
        <p data-testid="currency-locked-hint" className="px-1 text-xs text-muted-foreground">
          {t('currencyLocked')}
        </p>
      ) : null}
    </div>
  );
}
