'use client';
/* eslint-disable react-hooks/incompatible-library -- RHF watch() is known-incompatible with React Compiler */

import { useCategoryLabels } from '@/i18n/cashbook-labels';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { overlay } from 'overlay-kit';
import dayjs from 'dayjs';
import { ChevronLeft, Split } from 'lucide-react';
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  Input,
  Button,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Tabs,
  TabsList,
  TabsTrigger,
  MoneyInput,
} from '@uandi/ui';
import type {
  CashbookEntry,
  CashbookEntryType,
  CashbookCategory,
  CategoryGroup,
  NewCashbookEntry,
} from '@/types';
import { toNewEntry } from '@/utils/cashbook-entry-draft';
import { useAddCategory } from '@/hooks/useCashbookCategories';
import { useCoupleMembers } from '@/hooks/useCoupleMembers';
import { useCurrency } from '@/hooks/useCurrency';
import { trackFeature } from '@/lib/analytics';
import { CategoryChips } from './CategoryChips';
import { CategoryForm } from './CategoryForm';
import { AuthorAvatar } from './AuthorAvatar';

const TAB_ORDER: CashbookEntryType[] = ['expense', 'income'];
// 가상 키보드가 다 올라와 --keyboard-inset 이 반영될 때까지의 여유.
const KEYBOARD_SETTLE_MS = 350;

/** 에러 문구는 로케일을 타므로 컴포넌트 안에서 만든다 */
function buildSchema(msg: {
  amountRequired: string;
  amountInteger: string;
  categoryRequired: string;
}) {
  return z.object({
    amount: z
      .number({ error: msg.amountRequired })
      .positive(msg.amountRequired)
      .int(msg.amountInteger),
    category: z.string().min(1, msg.categoryRequired),
    date: z.string().min(1),
    description: z.string(),
  });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

type EntryFormProps = {
  categories: CashbookCategory[];
  coupleId: string | null;
  editingEntry?: CashbookEntry;
  prefill?: {
    type?: CashbookEntryType;
    amount?: number;
    category?: string;
    description?: string;
    date?: string;
  };
  onSubmit: (data: NewCashbookEntry) => void;
  /** 삭제 요청. false 를 돌려주면(확인 취소 등) 시트를 닫지 않는다. */
  onDelete?: () => void | boolean | Promise<boolean>;
  /**
   * 내역 나누기 시트로 넘어간다(docs/pages/inner/cashbook-split.md). 넘기면 나누기 버튼이 보인다 —
   * 저장된 내역의 수정 폼, 그리고 미리보기·말랑이 확인 카드의 내역을 고치는 폼(`prefill`)에서 쓴다.
   * 자동 기록 내역은 카테고리에 묶인 고정 id라 버튼을 숨긴다.
   */
  onSplit?: () => void;
  onClose: () => void;
  createdBy: string;
  /** 시트 제목 override. 예측 추가/수정 등 재사용 시 사용. 미지정 시 내역 추가/수정. */
  title?: string;
};

export function EntryForm({
  categories,
  coupleId,
  editingEntry,
  prefill,
  onSubmit,
  onDelete,
  onSplit,
  onClose,
  createdBy,
  title,
}: EntryFormProps) {
  const t = useTranslations('cashbook.entryForm');
  const currency = useCurrency();
  const labels = useCategoryLabels();
  const schema = buildSchema({
    amountRequired: t('amountRequired'),
    amountInteger: t('amountInteger'),
    categoryRequired: t('categoryRequired'),
  });
  const [activeType, setActiveType] = useState<CashbookEntryType>(
    editingEntry?.type ?? prefill?.type ?? 'expense'
  );
  const addCategoryMutation = useAddCategory(coupleId);

  // 편집 모드에서만 작성자 표시 (신규 추가 시 작성자는 본인이고 아직 저장 전).
  const { data: members } = useCoupleMembers(coupleId);
  const author = editingEntry ? members?.find((m) => m.uid === editingEntry.createdBy) : undefined;

  // 안드로이드 하드웨어/브라우저 뒤로가기는 전역 OverlayBackButtonHandler가
  // (overlay-kit 오버레이 단위로) 페이지 이동 대신 닫기로 처리한다.

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: editingEntry?.amount ?? prefill?.amount ?? (undefined as unknown as number),
      category: editingEntry?.category ?? prefill?.category ?? '',
      date: editingEntry
        ? dayjs(editingEntry.date.toDate()).format('YYYY-MM-DD')
        : (prefill?.date ?? dayjs().format('YYYY-MM-DD')),
      description: editingEntry?.description ?? prefill?.description ?? '',
    },
  });

  const selectedCategory = form.watch('category');

  const typeCategories = categories.filter((c) => c.group === (activeType as CategoryGroup));

  const handleSubmit = (data: FormValues) => {
    onSubmit(toNewEntry({ ...data, type: activeType }, createdBy));
    onClose();
  };

  return (
    <SheetContent
      side="bottom"
      // 하단 시트는 키보드 높이(--keyboard-inset)만큼 위로 올라간다(SheetContent). 전체 화면 높이를
      // 그대로 두면 윗부분(금액 입력칸)이 화면 위로 밀려나 스크롤로도 닿지 않으므로 높이도 그만큼 줄인다.
      className="flex h-[calc(100dvh-var(--keyboard-inset,0px))] max-h-none w-full flex-col gap-0 rounded-none border-0 p-0 [&>button]:hidden"
      data-testid="entry-form-sheet"
    >
      <SheetHeader className="flex-row items-center gap-1 space-y-0 border-b border-border px-2 py-2 text-left">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0"
          onClick={onClose}
          aria-label={t('close')}
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <SheetTitle className="min-w-0 flex-1 truncate text-base">
          {title ?? (editingEntry ? t('editTitle') : t('addTitle'))}
        </SheetTitle>
        {author && (
          <div className="flex shrink-0 items-center gap-1.5 pr-1 text-xs text-muted-foreground">
            <AuthorAvatar author={author} />
            <span className="max-w-[88px] truncate">{author.displayName}</span>
          </div>
        )}
      </SheetHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)} className="flex min-h-0 flex-1 flex-col">
          <div
            className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 overflow-y-auto overflow-x-hidden px-4 pb-6 pt-4"
            onFocus={(e) => {
              // 키보드가 올라와 스크롤 영역이 줄어든 뒤에도 포커스한 입력칸이 보이게 한다.
              const target = e.target;
              if (!(target instanceof HTMLInputElement)) return;
              setTimeout(() => target.scrollIntoView({ block: 'nearest' }), KEYBOARD_SETTLE_MS);
            }}
          >
            <Tabs
              value={activeType}
              onValueChange={(v) => {
                setActiveType(v as CashbookEntryType);
                form.setValue('category', '');
              }}
            >
              <TabsList className="w-full">
                {TAB_ORDER.map((type) => (
                  <TabsTrigger key={type} value={type} className="flex-1">
                    {labels.group(type as CategoryGroup)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            <FormField
              control={form.control}
              name="amount"
              render={({ field: { value, onChange, ...field } }) => (
                <FormItem>
                  <FormLabel>{t('amount')}</FormLabel>
                  <FormControl>
                    <MoneyInput
                      currency={currency}
                      placeholder="0"
                      className="text-right text-lg font-semibold"
                      {...field}
                      value={value}
                      onValueChange={onChange}
                    />
                  </FormControl>
                  <FormMessage />
                  {onSplit && !editingEntry?.autoRecord && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="-mr-2 self-end text-muted-foreground"
                      data-testid="entry-form-split"
                      onClick={() => {
                        onClose();
                        onSplit();
                      }}
                    >
                      <Split className="mr-1 h-4 w-4" />
                      {t('split')}
                    </Button>
                  )}
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('category')}</FormLabel>
                  <FormControl>
                    <CategoryChips
                      key={activeType}
                      categories={typeCategories}
                      activeType={activeType}
                      value={field.value}
                      memo={form.watch('description')}
                      onChange={field.onChange}
                      disableAdd={!coupleId}
                      onAddCategory={() => {
                        overlay.open(({ isOpen, close, unmount }) => (
                          <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
                            <CategoryForm
                              group={activeType as CategoryGroup}
                              takenNames={categories
                                .filter((c) => c.group === activeType)
                                .map((c) => c.name)}
                              isSubmitting={addCategoryMutation.isPending}
                              onSubmit={async (data) => {
                                await addCategoryMutation.mutateAsync({
                                  group: activeType as CategoryGroup,
                                  subGroup: data.subGroup as CashbookCategory['subGroup'],
                                  name: data.name,
                                  icon: data.icon,
                                  color: data.color,
                                  isDefault: false,
                                  sortOrder: typeCategories.length,
                                  parentCategoryId: null,
                                  description: data.description,
                                  examples: data.examples,
                                });
                                trackFeature('category', 'screen');
                                field.onChange(data.name);
                              }}
                              onClose={() => {
                                close();
                                setTimeout(unmount, 300);
                              }}
                            />
                          </Sheet>
                        ));
                      }}
                    />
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
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('memo')}</FormLabel>
                  <FormControl>
                    <Input placeholder={t('memoPlaceholder')} {...field} />
                  </FormControl>
                </FormItem>
              )}
            />
          </div>

          <div className="border-t border-border bg-background">
            <div className="mx-auto flex w-full max-w-md gap-2 px-4 pt-3 pb-[calc(0.75rem+var(--safe-bottom))]">
              {editingEntry && onDelete && (
                <Button
                  type="button"
                  variant="destructive"
                  className="flex-1"
                  onClick={async () => {
                    const deleted = await onDelete();
                    if (deleted !== false) onClose();
                  }}
                >
                  {t('delete')}
                </Button>
              )}
              <Button
                type="submit"
                className="flex-1"
                disabled={!selectedCategory || !form.watch('amount')}
              >
                {t('save')}
              </Button>
            </div>
          </div>
        </form>
      </Form>
    </SheetContent>
  );
}
