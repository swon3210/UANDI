'use client';

import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Button,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  MoneyInput,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@uandi/ui';
import { useCurrency } from '@/hooks/useCurrency';
import { formatCurrencyUnit } from '@/utils/currency';

type ForecastBalanceFormProps = {
  /** 기존 기준점이 있으면 지금 계산된 오늘 예상 잔액 */
  initialAmount?: number;
  /** 시트를 닫는 일은 넘긴 쪽(페이지)이 한다 */
  onSubmit: (amount: number) => void | Promise<void>;
};

const buildSchema = (msg: { amountRequired: string; min: string }) =>
  z.object({
    amount: z.number({ error: msg.amountRequired }).int(msg.min).min(0, msg.min),
  });

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

/**
 * 실제 잔액 입력 시트 내용 — 커플 합계 한 숫자. 저장하면 기준점 = (오늘, 금액).
 * 명세: docs/pages/inner/cashbook-forecast.md 「잔액 시트」
 */
export function ForecastBalanceForm({ initialAmount, onSubmit }: ForecastBalanceFormProps) {
  const t = useTranslations('cashbook.forecast.balance');
  const currency = useCurrency();
  const form = useForm<FormValues>({
    resolver: zodResolver(
      buildSchema({ amountRequired: t('errors.amountRequired'), min: t('errors.min') })
    ),
    defaultValues: { amount: initialAmount ?? ('' as unknown as number) },
  });

  return (
    <SheetContent
      side="bottom"
      className="flex max-h-[90vh] flex-col rounded-t-[20px]"
      data-testid="forecast-balance-sheet"
    >
      <SheetHeader>
        <SheetTitle>{t('title')}</SheetTitle>
        <SheetDescription className="text-xs leading-5">{t('hint')}</SheetDescription>
      </SheetHeader>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((data) => onSubmit(data.amount))}
          className="flex flex-col gap-4 px-1 pb-6 pt-2"
        >
          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('amount')}</FormLabel>
                <FormControl>
                  <div className="relative">
                    <MoneyInput
                      currency={currency}
                      placeholder="0"
                      className="pr-8 text-right text-lg font-semibold"
                      data-testid="forecast-balance-input"
                      name={field.name}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={(field.value as unknown) === '' ? undefined : field.value}
                      onValueChange={field.onChange}
                    />
                    {currency === 'KRW' ? (
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                        {formatCurrencyUnit()}
                      </span>
                    ) : null}
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button
            type="submit"
            disabled={form.formState.isSubmitting}
            data-testid="forecast-balance-save"
          >
            {t('save')}
          </Button>
        </form>
      </Form>
    </SheetContent>
  );
}
