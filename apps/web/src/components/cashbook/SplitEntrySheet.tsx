'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Info, Loader2, Plus, ReceiptText, X } from 'lucide-react';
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
import { MAX_RECEIPT_IMAGES } from '@/lib/ai/parse-receipt-core';
import type { CashbookEntryType, EntrySplitPart } from '@/types';
import { formatDay } from '@/utils/date';
import {
  draftFromReceiptItems,
  receiptForEntry,
  moveSplitItem,
  reassignSplitItems,
  splitRemainder,
  toSplitParts,
  type SplitDraft,
  type SplitItem,
  type SplitRowDraft,
} from '@/utils/split-entry';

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

/** 영수증에서 읽은 결과(`POST /api/ai/parse-receipt`) */
export type SplitReceipt = {
  items: { name: string; amount: number; category: string }[];
  /** 영수증의 최종 결제 금액. 읽지 못했으면 null */
  receiptTotal: number | null;
  /** 가계부 통화가 아닌 영수증이면 그 통화. 금액은 내역 금액에 비례해 환산해서 쓴다 */
  foreignCurrency?: string;
};

type SplitEntrySheetProps = {
  entry: SplitSourceEntry;
  /** 내역과 같은 구분(지출/수입)의 카테고리 이름. 순서대로 선택지에 나온다. */
  categoryNames: string[];
  currency: CurrencyCode;
  /** 처음에 채워 둘 추가 줄. 없으면 빈 줄 하나로 연다. */
  initialRows?: SplitRowDraft[];
  /** 처음부터 영수증으로 채워 둘 때의 품목(`initialRows`와 짝이 맞아야 한다)과 영수증 합계 */
  initialItems?: SplitItem[];
  initialReceiptTotal?: number | null;
  /** 외화 영수증을 환산해 채운 값이면 그 통화(안내용) */
  initialConvertedFrom?: string;
  /**
   * 영수증 사진을 읽는다. 주지 않으면 [영수증으로 채우기] 버튼이 없다.
   * 품목을 찾지 못했거나 실패했으면 null — 시트는 줄을 그대로 두고, 안내는 호출한 쪽이 한다.
   */
  onReadReceipt?: (files: File[]) => Promise<SplitReceipt | null>;
  isSubmitting?: boolean;
  /** 확인 버튼 문구. 없으면 "N건으로 나누기" */
  submitLabel?: string;
  /** 주면 아래에 [나누지 않기]가 생긴다(미리보기에서 나누기 제안을 물릴 때). */
  onUnsplit?: () => void;
  /** 첫 조각이 남는 금액 줄이고, 합은 항상 원래 금액과 같다. `items`는 그때의 품목 배치. */
  onSubmit: (
    parts: EntrySplitPart[],
    items: SplitItem[],
    receiptTotal: number | null,
    convertedFrom?: string
  ) => void;
  onClose: () => void;
};

/**
 * 내역 1건을 카테고리별 여러 건으로 나누는 시트(docs/pages/inner/cashbook-split.md).
 *
 * 첫 줄은 "남는 금액" 줄이다 — 금액을 입력하지 않고 `원래 금액 − 추가 줄 합계`를 보여 준다.
 * 그래서 합계가 원래 금액과 어긋날 수 없고, 사용자는 떼어 낼 금액만 적으면 된다.
 *
 * 영수증을 올리면(2단계) 읽은 품목으로 줄을 채운다. 품목은 자기 카테고리 줄 아래에 놓이고,
 * 다른 카테고리로 옮기면 두 줄의 금액이 함께 바뀐다.
 */
export function SplitEntrySheet({
  entry,
  categoryNames,
  currency,
  initialRows,
  initialItems,
  initialReceiptTotal = null,
  initialConvertedFrom,
  onReadReceipt,
  submitLabel,
  onUnsplit,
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
  const { fields, append, remove, replace } = useFieldArray({
    control: form.control,
    name: 'rows',
  });
  // 영수증에서 읽은 품목. 줄(RHF)과 함께 움직이며, 바꿀 때는 이벤트 핸들러에서 둘을 같이 바꾼다.
  const [items, setItems] = useState<SplitItem[]>(initialItems ?? []);
  const [receiptTotal, setReceiptTotal] = useState<number | null>(initialReceiptTotal);
  const [convertedFrom, setConvertedFrom] = useState<string | null>(initialConvertedFrom ?? null);
  const [isReading, setIsReading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const applyDraft = (draft: SplitDraft) => {
    replace(draft.rows.length > 0 ? draft.rows : [EMPTY_ROW]);
    setItems(draft.items);
  };

  const handleReceiptFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // 같은 파일을 다시 골라도 change가 나도록 비운다
    event.target.value = '';
    if (files.length === 0 || !onReadReceipt) return;
    setIsReading(true);
    try {
      const read = await onReadReceipt(files);
      if (!read) return;
      // 외화 영수증은 내역 금액에 비례해 환산한다
      const receipt = receiptForEntry(read, entry.amount);
      const draft = draftFromReceiptItems(
        receipt.items,
        form.getValues('remainderCategory'),
        entry.amount
      );
      form.setValue('remainderCategory', draft.remainderCategory);
      applyDraft(draft);
      setReceiptTotal(receipt.receiptTotal);
      setConvertedFrom(receipt.convertedFrom ?? null);
    } finally {
      setIsReading(false);
    }
  };

  const handleMoveItem = (itemId: string, category: string) => {
    applyDraft(
      moveSplitItem({ rows: form.getValues('rows'), items }, itemId, category, remainderCategory)
    );
  };

  const renderItems = (category: string) => {
    const own = items.filter((item) => item.category === category);
    if (own.length === 0) return null;
    return (
      <ul className="mt-2 space-y-1 border-t border-border pt-2">
        {own.map((item) => (
          <li key={item.id} className="flex items-center gap-2 text-sm" data-testid="split-item">
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{item.name}</span>
            <span className="shrink-0 tabular-nums">{formatCurrency(item.amount)}</span>
            <Select
              value={item.category || remainderCategory}
              onValueChange={(value) => handleMoveItem(item.id, value)}
            >
              <SelectTrigger
                className="h-8 w-28 shrink-0 px-2.5 text-xs"
                aria-label={t('itemMoveLabel', { name: item.name })}
                data-testid="split-item-move"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </li>
        ))}
      </ul>
    );
  };

  const handleSubmit = () => {
    if (parts) onSubmit(parts, items, receiptTotal, convertedFrom ?? undefined);
  };

  return (
    <SheetContent
      side="bottom"
      className="flex max-h-[90vh] flex-col rounded-t-[20px] outline-none"
      // 첫 버튼(영수증)에 포커스 링이 강조처럼 보이지 않게, 열릴 때는 시트 자체에 포커스를 둔다
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        (event.currentTarget as HTMLElement | null)?.focus();
      }}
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

            {onReadReceipt && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  data-testid="split-receipt-file-input"
                  onChange={handleReceiptFile}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  data-testid="split-receipt-attach"
                  disabled={isReading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {isReading ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <ReceiptText className="mr-1.5 h-4 w-4" />
                  )}
                  {isReading ? t('receiptReading') : t('receiptAttach')}
                </Button>
                <p
                  className="-mt-2 text-center text-[11px] text-muted-foreground"
                  data-testid="split-receipt-hint"
                >
                  {t('receiptHint', { max: MAX_RECEIPT_IMAGES })}
                </p>
              </>
            )}

            {convertedFrom && (
              <p
                className="flex gap-1.5 rounded-xl bg-muted px-3 py-2.5 text-xs text-muted-foreground"
                data-testid="split-receipt-converted"
              >
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{t('receiptConverted', { currency: convertedFrom })}</span>
              </p>
            )}

            {receiptTotal != null && receiptTotal !== entry.amount && (
              <p
                className="flex gap-1.5 rounded-xl bg-muted px-3 py-2.5 text-xs text-muted-foreground"
                data-testid="split-receipt-mismatch"
              >
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {t('receiptMismatch', {
                    receipt: formatCurrency(receiptTotal),
                    amount: formatCurrency(entry.amount),
                  })}
                </span>
              </p>
            )}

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
              {renderItems('')}
            </div>

            {fields.map((item, index) => (
              <div
                key={item.id}
                className="rounded-xl border border-border p-3"
                data-testid="split-row"
              >
                <div className="flex items-center gap-2">
                  <FormField
                    control={form.control}
                    name={`rows.${index}.category`}
                    render={({ field }) => (
                      <FormItem className="min-w-0 flex-1 space-y-0">
                        <FormControl>
                          <Select
                            value={field.value}
                            onValueChange={(value) => {
                              setItems((prev) => reassignSplitItems(prev, field.value, value));
                              field.onChange(value);
                            }}
                          >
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
                    onClick={() => {
                      setItems((prev) => reassignSplitItems(prev, rows[index]?.category ?? '', ''));
                      remove(index);
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                {rows[index]?.category ? renderItems(rows[index].category) : null}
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

          {onUnsplit && (
            <Button
              type="button"
              variant="ghost"
              className="mb-1 h-9 w-full text-muted-foreground"
              data-testid="split-unsplit"
              onClick={onUnsplit}
            >
              {t('unsplit')}
            </Button>
          )}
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
              {submitLabel ?? t('submit', { count: fields.length + 1 })}
            </Button>
          </div>
        </form>
      </Form>
    </SheetContent>
  );
}
