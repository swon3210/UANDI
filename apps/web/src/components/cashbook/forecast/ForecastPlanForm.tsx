'use client';

import { useTranslations } from 'next-intl';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import dayjs from 'dayjs';
import { Info } from 'lucide-react';
import {
  Button,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  MoneyInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@uandi/ui';
import { useCurrency } from '@/hooks/useCurrency';
import { formatCurrencyUnit } from '@/utils/currency';

const NAME_MAX = 30;
const DATE_KEY = 'YYYY-MM-DD';

export type PlanFormValue = {
  type: 'income' | 'expense';
  name: string;
  amount: number;
  date: Date;
  category: string;
};

export type PlanFormCategory = { name: string; group: 'income' | 'expense' };

type ForecastPlanFormProps = {
  initial?: PlanFormValue;
  categories: PlanFormCategory[];
  today: Date;
  /** 예상 기간(3개월)의 마지막 날. 이 뒤 날짜면 "아직 반영되지 않아요" 안내 */
  horizonLast: Date;
  onSubmit: (value: PlanFormValue) => void | Promise<void>;
  /** 있으면 수정 모드(삭제 버튼) */
  onDelete?: () => void | Promise<void>;
};

type Messages = {
  nameRequired: string;
  nameMax: string;
  amountRequired: string;
  amountMin: string;
  dateRequired: string;
  dateRange: string;
  categoryRequired: string;
};

const buildSchema = (msg: Messages, min: string, max: string) =>
  z.object({
    type: z.enum(['income', 'expense']),
    name: z.string().trim().min(1, msg.nameRequired).max(NAME_MAX, msg.nameMax),
    amount: z.number({ error: msg.amountRequired }).int(msg.amountMin).min(1, msg.amountMin),
    date: z
      .string()
      .min(1, msg.dateRequired)
      .refine((v) => v >= min && v <= max, msg.dateRange),
    category: z.string().min(1, msg.categoryRequired),
  });

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

/**
 * 계획(일회성 수입·지출) 추가·수정 시트 내용. 저장하면 cashbookPredictions(source: 'calendar')가 된다.
 * 시트를 닫는 일은 onSubmit/onDelete를 넘긴 쪽(페이지)이 한다.
 * 명세: docs/pages/inner/cashbook-forecast.md 「계획 시트」
 */
export function ForecastPlanForm({
  initial,
  categories,
  today,
  horizonLast,
  onSubmit,
  onDelete,
}: ForecastPlanFormProps) {
  const t = useTranslations('cashbook.forecast.plan');
  const currency = useCurrency();
  const min = dayjs(today).format(DATE_KEY);
  const max = dayjs(today).add(1, 'year').format(DATE_KEY);
  const schema = buildSchema(
    {
      nameRequired: t('errors.nameRequired'),
      nameMax: t('errors.nameMax'),
      amountRequired: t('errors.amountRequired'),
      amountMin: t('errors.amountMin'),
      dateRequired: t('errors.dateRequired'),
      dateRange: t('errors.dateRange'),
      categoryRequired: t('errors.categoryRequired'),
    },
    min,
    max
  );

  const firstOf = (type: 'income' | 'expense') =>
    categories.find((c) => c.group === type)?.name ?? '';
  const initialType = initial?.type ?? 'expense';

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: initialType,
      name: initial?.name ?? '',
      amount: initial?.amount ?? ('' as unknown as number),
      date: initial ? dayjs(initial.date).format(DATE_KEY) : '',
      category: initial?.category ?? firstOf(initialType),
    },
  });

  const type = useWatch({ control: form.control, name: 'type' });
  const date = useWatch({ control: form.control, name: 'date' });
  const options = categories.filter((c) => c.group === type);
  const outOfRange = !!date && date > dayjs(horizonLast).format(DATE_KEY) && date <= max;

  const handleTypeChange = (next: string) => {
    const nextType = next === 'income' ? 'income' : 'expense';
    form.setValue('type', nextType);
    form.setValue('category', firstOf(nextType), { shouldValidate: form.formState.isSubmitted });
  };

  const handleSubmit = async (data: FormValues) => {
    await onSubmit({
      type: data.type,
      name: data.name.trim(),
      amount: data.amount,
      date: dayjs(data.date).hour(12).toDate(),
      category: data.category,
    });
  };

  return (
    <SheetContent
      side="bottom"
      className="flex max-h-[90vh] flex-col rounded-t-[20px]"
      data-testid="forecast-plan-sheet"
    >
      <SheetHeader>
        <SheetTitle>{onDelete ? t('editTitle') : t('addTitle')}</SheetTitle>
        <SheetDescription className="text-xs leading-5">{t('description')}</SheetDescription>
      </SheetHeader>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(handleSubmit)}
          className="flex flex-col gap-4 overflow-y-auto overflow-x-hidden px-1 pb-6 pt-2"
        >
          <Tabs value={type} onValueChange={handleTypeChange}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="expense" data-testid="forecast-plan-type-expense">
                {t('expense')}
              </TabsTrigger>
              <TabsTrigger value="income" data-testid="forecast-plan-type-income">
                {t('income')}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('name')}</FormLabel>
                <FormControl>
                  <Input
                    placeholder={t('namePlaceholder')}
                    maxLength={NAME_MAX}
                    data-testid="forecast-plan-name"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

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
                      className="pr-8 text-right text-base font-semibold"
                      data-testid="forecast-plan-amount"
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

          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('date')}</FormLabel>
                <FormControl>
                  <Input
                    type="date"
                    min={min}
                    max={max}
                    data-testid="forecast-plan-date"
                    {...field}
                  />
                </FormControl>
                {outOfRange && (
                  <p
                    className="flex items-center gap-1 text-xs text-muted-foreground"
                    data-testid="forecast-plan-out-of-range"
                  >
                    <Info size={12} aria-hidden />
                    {t('outOfRange')}
                  </p>
                )}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('category')}</FormLabel>
                {options.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t('noCategory')}</p>
                ) : (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger data-testid="forecast-plan-category">
                        <SelectValue placeholder={t('categoryPlaceholder')} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {options.map((c) => (
                        <SelectItem key={c.name} value={c.name}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="mt-2 flex gap-2">
            {onDelete && (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => onDelete()}
                data-testid="forecast-plan-delete"
              >
                {t('delete')}
              </Button>
            )}
            <Button
              type="submit"
              className="flex-1"
              disabled={form.formState.isSubmitting}
              data-testid="forecast-plan-save"
            >
              {t('save')}
            </Button>
          </div>
        </form>
      </Form>
    </SheetContent>
  );
}
