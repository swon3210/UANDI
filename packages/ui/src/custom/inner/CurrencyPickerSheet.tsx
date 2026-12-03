'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import {
  CURRENCIES,
  currencyName,
  currencySymbol,
  type CurrencyCode,
  type MoneyLocale,
} from '@uandi/cashbook-core/utils/money';
import { Button } from '../../components/button';
import { RadioGroup, RadioGroupItem } from '../../components/radio-group';
import { SheetContent, SheetDescription, SheetHeader, SheetTitle } from '../../components/sheet';

export type CurrencyPickerSheetProps = {
  /** 처음 선택된 통화 */
  initialCurrency: CurrencyCode;
  /** 확인 콜백 */
  onConfirm: (currency: CurrencyCode) => void | Promise<void>;
  isPending?: boolean;
};

/**
 * 가계부 통화 선택 시트 (docs/11-multi-currency.md). 새 커플을 만들 때(영어 화면)와 가계부 설정에서 쓴다.
 * 통화 이름은 Intl.DisplayNames 로 표시 언어에 맞춰 보여 준다. overlay-kit Sheet 안에서 사용한다.
 */
export function CurrencyPickerSheet({
  initialCurrency,
  onConfirm,
  isPending,
}: CurrencyPickerSheetProps) {
  const t = useTranslations('ui.currency');
  const locale = (useLocale() === 'en' ? 'en' : 'ko') as MoneyLocale;
  const [selected, setSelected] = useState<CurrencyCode>(initialCurrency);

  return (
    <SheetContent
      side="bottom"
      data-testid="currency-picker-sheet"
      className="flex max-h-[90vh] flex-col rounded-t-[20px]"
    >
      <SheetHeader>
        <SheetTitle>{t('title')}</SheetTitle>
        <SheetDescription>{t('description')}</SheetDescription>
      </SheetHeader>

      <RadioGroup
        value={selected}
        onValueChange={(v) => setSelected(v as CurrencyCode)}
        className="mt-4 flex-1 space-y-2 overflow-y-auto"
      >
        {CURRENCIES.map((code) => (
          <label
            key={code}
            htmlFor={`currency-${code}`}
            data-testid={`currency-option-${code}`}
            className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-border px-3 py-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5"
          >
            <RadioGroupItem value={code} id={`currency-${code}`} />
            <span className="w-8 text-center font-semibold">{currencySymbol(code, locale)}</span>
            <span className="flex-1">{currencyName(code, locale)}</span>
            <span className="text-xs text-muted-foreground">{code}</span>
          </label>
        ))}
      </RadioGroup>

      <Button
        type="button"
        className="mt-4 w-full"
        data-testid="currency-picker-confirm"
        disabled={isPending}
        onClick={() => onConfirm(selected)}
      >
        {isPending ? t('saving') : t('confirm')}
      </Button>
    </SheetContent>
  );
}
