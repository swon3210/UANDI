'use client';
/* eslint-disable react-hooks/incompatible-library -- RHF watch() is known-incompatible with React Compiler */

import { useLocale, useTranslations } from 'next-intl';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, X } from 'lucide-react';
import { formatCurrency as formatMoney, type CurrencyCode } from '@uandi/cashbook-core';
import {
  Button,
  Form,
  FormControl,
  FormField,
  FormItem,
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
} from '@uandi/ui';
import type { CashbookEntryType, EntrySplitPart } from '@/types';
import { formatDay } from '@/utils/date';
import { splitRemainder, toSplitParts, type SplitRowDraft } from '@/utils/split-entry';

const schema = z.object({
  remainderCategory: z.string().min(1),
  rows: z
    .array(
      z.object({
        category: z.string(),
        amount: z.number().int().positive().optional(),
      })
    )
    .min(1),
});

type FormValues = z.infer<typeof schema>;

const EMPTY_ROW: SplitRowDraft = { category: '' };

/** 나눌 내역에서 시트가 읽는 값 */
export type SplitSourceEntry = {
  type: CashbookEntryType;
  amount: number;
  category: string;
  description: string;
  date: Date;
};

type SplitEntrySheetProps = {
  entry: SplitSourceEntry;
  /** 내역과 같은 구분(지출/수입)의 카테고리 이름. 순서대로 선택지에 나온다. */
  categoryNames: string[];
  currency: CurrencyCode;
  /** 처음에 채워 둘 추가 줄. 없으면 빈 줄 하나로 연다. */
  initialRows?: SplitRowDraft[];
  isSubmitting?: boolean;
  /** 첫 조각이 남는 금액 줄이고, 합은 항상 원래 금액과 같다. */
  onSubmit: (parts: EntrySplitPart[]) => void;
  onClose: () => void;
};

/**
 * 내역 1건을 카테고리별 여러 건으로 나누는 시트(docs/pages/inner/cashbook-split.md).
 *
 * 첫 줄은 "남는 금액" 줄이다 — 금액을 입력하지 않고 `원래 금액 − 추가 줄 합계`를 보여 준다.
 * 그래서 합계가 원래 금액과 어긋날 수 없고, 사용자는 떼어 낼 금액만 적으면 된다.
 */
export function SplitEntrySheet({
  entry,
  categoryNames,
  currency,
  initialRows,
  isSubmitting = false,
  onSubmit,
  onClose,
}: SplitEntrySheetProps) {
  const t = useTranslations('cashbook.split');
  const locale = useLocale();
  // 금액 입력칸과 같은 통화로 보여 준다(전역 통화가 아니라 넘겨받은 값)
  const formatCurrency = (amount: number) => formatMoney(amount, locale, currency);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      remainderCategory: entry.category,
      rows: initialRows && initialRows.length > 0 ? initialRows : [EMPTY_ROW],
    },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'rows' });

  const rows = form.watch('rows');
  const remainderCategory = form.watch('remainderCategory');
  const remainder = splitRemainder(entry.amount, rows);
  const parts = toSplitParts(entry.amount, remainderCategory, rows);
  const isOver = remainder <= 0;

  // 지워진 카테고리를 쓰는 내역도 나눌 수 있게, 목록에 없는 원래 카테고리는 맨 앞에 넣는다
  const options = categoryNames.includes(entry.category)
    ? categoryNames
    : [entry.category, ...categoryNames];
  const takenBy = (name: string, selfValue: string) =>
    name !== selfValue && (name === remainderCategory || rows.some((r) => r.category === name));

  const handleSubmit = () => {
    if (parts) onSubmit(parts);
  };

  return (
    <SheetContent
      side="bottom"
      className="flex max-h-[90vh] flex-col rounded-t-[20px]"
      data-testid="split-entry-sheet"
    >
      <SheetHeader className="text-left">
        <SheetTitle>{t('title')}</SheetTitle>
        <SheetDescription>{t('description')}</SheetDescription>
      </SheetHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto py-4">
            <div className="rounded-xl bg-muted px-3 py-2.5" data-testid="split-source">
              <p className="truncate text-xs text-muted-foreground">
                {entry.description
                  ? t('sourceWithMemo', { date: formatDay(entry.date), memo: entry.description })
                  : formatDay(entry.date)}
              </p>
              <p
                className={`text-lg font-semibold tabular-nums ${
                  entry.type === 'income' ? 'text-income' : 'text-expense'
                }`}
              >
                {formatCurrency(entry.amount)}
              </p>
            </div>

            <div className="rounded-xl border border-border p-3" data-testid="split-remainder-row">
              <div className="flex items-center gap-2">
                <FormField
                  control={form.control}
                  name="remainderCategory"
                  render={({ field }) => (
                    <FormItem className="min-w-0 flex-1 space-y-0">
                      <FormControl>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger
                            aria-label={t('remainderCategoryLabel')}
                            data-testid="split-remainder-category"
                          >
                            <SelectValue placeholder={t('categoryPlaceholder')} />
                          </SelectTrigger>
                          <SelectContent>
                            {options.map((name) => (
                              <SelectItem
                                key={name}
                                value={name}
                                disabled={takenBy(name, field.value)}
                              >
                                {name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormControl>
                    </FormItem>
                  )}
                />
                <span
                  className={`w-32 shrink-0 pr-3 text-right font-semibold tabular-nums ${
                    isOver ? 'text-destructive' : 'text-foreground'
                  }`}
                  data-testid="split-remainder-amount"
                >
                  {formatCurrency(remainder)}
                </span>
                {/* 추가 줄의 지우기 버튼 자리만큼 비워 금액 열을 맞춘다 */}
                <span className="w-9 shrink-0" aria-hidden />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{t('remainderHint')}</p>
            </div>

            {fields.map((item, index) => (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-xl border border-border p-3"
                data-testid="split-row"
              >
                <FormField
                  control={form.control}
                  name={`rows.${index}.category`}
                  render={({ field }) => (
                    <FormItem className="min-w-0 flex-1 space-y-0">
                      <FormControl>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger
                            aria-label={t('rowCategoryLabel', { n: index + 1 })}
                            data-testid="split-row-category"
                          >
                            <SelectValue placeholder={t('categoryPlaceholder')} />
                          </SelectTrigger>
                          <SelectContent>
                            {options.map((name) => (
                              <SelectItem
                                key={name}
                                value={name}
                                disabled={takenBy(name, field.value)}
                              >
                                {name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`rows.${index}.amount`}
                  render={({ field: { value, onChange, ...field } }) => (
                    <FormItem className="w-32 shrink-0 space-y-0">
                      <FormControl>
                        <MoneyInput
                          currency={currency}
                          placeholder="0"
                          aria-label={t('rowAmountLabel', { n: index + 1 })}
                          className="text-right font-semibold"
                          data-testid="split-row-amount"
                          {...field}
                          value={value}
                          onValueChange={onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0 text-muted-foreground"
                  aria-label={t('removeRow', { n: index + 1 })}
                  data-testid="split-row-remove"
                  disabled={fields.length === 1}
                  onClick={() => remove(index)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}

            <Button
              type="button"
              variant="ghost"
              className="w-full justify-start text-muted-foreground"
              data-testid="split-add-row"
              disabled={fields.length + 1 >= options.length}
              onClick={() => append(EMPTY_ROW)}
            >
              <Plus className="mr-1 h-4 w-4" />
              {t('addRow')}
            </Button>

            {isOver && (
              <p className="text-sm text-destructive" role="alert" data-testid="split-over-message">
                {t('overMessage')}
              </p>
            )}
          </div>

          <div className="flex gap-2 border-t border-border pt-3">
            <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              className="flex-1"
              data-testid="split-submit"
              disabled={!parts || isSubmitting}
            >
              {t('submit', { count: fields.length + 1 })}
            </Button>
          </div>
        </form>
      </Form>
    </SheetContent>
  );
}
