'use client';

import { useCategoryLabels, useFormatRecurrence } from '@/i18n/cashbook-labels';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import { useForm, useWatch, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  Input,
  Button,
  Badge,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  cn,
  RadioGroup,
  RadioGroupItem,
  Label,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@uandi/ui';
import { ChevronDown, Lock, Plus, Trash2 } from 'lucide-react';
import type { CashbookCategory, CategoryGroup, CategorySubGroup } from '@/types';
import {
  SUB_GROUPS_BY_GROUP,
  RECURRENCE_SUBGROUPS,
  COLOR_PRESETS,
} from '@/constants/default-categories';
import { IconPicker } from './IconPicker';
import { ColorPicker } from './ColorPicker';
import { CategoryIcon } from './CategoryIcon';
import { ExampleTagInput, ExampleChipList, EXAMPLES_MAX } from './ExampleTagInput';
import {
  CATEGORY_DESCRIPTION_MAX,
  CATEGORY_EXAMPLE_MAX_LENGTH,
} from '@/utils/cashbook-category-draft';
import { formatCurrency } from '@/utils/currency';
import { categoryEditImpact } from '@/utils/category-edit-impact';
import { buildRecurrencePayload } from '@/utils/recurrence-form';
import { RecurringScheduleFields, type PayerOption } from './RecurringScheduleFields';

/** 아이콘을 고르지 않고 저장할 때 쓰는 기본 아이콘 */
const FALLBACK_ICON = 'tag';

/** 새 카테고리의 기본 구분. 지출은 말랑이가 만들 때와 같은 변동 지출 (공통). */
const DEFAULT_SUB_GROUP: Record<CategoryGroup, CategorySubGroup> = {
  income: 'regular_income',
  expense: 'variable_common',
};

/** 접어 두는 설정. 한 번에 하나만 펼쳐 폼이 길어지지 않게 한다. */
type FoldedPanel = 'look' | 'recurrence' | 'details';

/** 로케일별 폼 에러 문구 (cashbook.categoryForm) */
type CategoryFormMessages = {
  amountInteger: string;
  autoRecordAmount: string;
  payerRequired: string;
  dayRequired: string;
  weekRequired: string;
  weekdayRequired: string;
  nameRequired: string;
  iconRequired: string;
  subGroupRequired: string;
  descriptionTooLong: string;
  tooManyExamples: string;
  duplicateName: string;
};

const buildRecurrenceSchema = (msg: CategoryFormMessages) =>
  z
    .object({
      enabled: z.boolean(),
      kind: z.enum(['dayOfMonth', 'nthWeekday']),
      dayOfMonth: z.number().min(1).max(31).optional(),
      week: z.number().optional(),
      weekday: z.number().min(1).max(7).optional(),
      leadDays: z.number().min(0).max(7).optional(),
      expectedAmount: z.number().int(msg.amountInteger).min(0).nullable().optional(),
      intervalMonths: z.number().optional(),
      anchorMonth: z.string().optional(),
      // 발생일 자동 기록(docs/pages/inner/cashbook-recurring-auto-record.md)
      autoRecord: z.boolean().optional(),
      payerUid: z.string().nullable().optional(),
    })
    .superRefine((val, ctx) => {
      if (!val.enabled) return;
      if (val.autoRecord) {
        if (val.expectedAmount == null || val.expectedAmount <= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: msg.autoRecordAmount,
            path: ['autoRecord'],
          });
        }
        if (!val.payerUid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: msg.payerRequired,
            path: ['payerUid'],
          });
        }
      }
      if (val.kind === 'dayOfMonth') {
        if (val.dayOfMonth == null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: msg.dayRequired,
            path: ['dayOfMonth'],
          });
        }
      } else {
        if (val.week == null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: msg.weekRequired,
            path: ['week'],
          });
        }
        if (val.weekday == null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: msg.weekdayRequired,
            path: ['weekday'],
          });
        }
      }
    });

const buildSchema = (msg: CategoryFormMessages) =>
  z.object({
    name: z.string().trim().min(1, msg.nameRequired),
    icon: z.string().min(1, msg.iconRequired),
    color: z.string().min(1),
    subGroup: z.string().min(1, msg.subGroupRequired),
    description: z.string().max(CATEGORY_DESCRIPTION_MAX, msg.descriptionTooLong),
    examples: z
      .array(z.string().min(1).max(CATEGORY_EXAMPLE_MAX_LENGTH))
      .max(EXAMPLES_MAX, msg.tooManyExamples),
    recurrence: buildRecurrenceSchema(msg),
  });

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

/** 추가 모드에서 폼을 미리 채울 값(정기 발생 제안 → 새 고정 카테고리 만들기 등). */
export type CategoryFormInitialValues = Partial<
  Pick<FormValues, 'name' | 'icon' | 'color' | 'description' | 'examples' | 'recurrence'>
>;

type CategoryFormProps = {
  group: CategoryGroup;
  /** 자식 추가 모드. 값이 있으면 부모가 잠긴 상태로 표시되고 subGroup도 부모 값 고정. */
  parentCategory?: CashbookCategory;
  editingCategory?: CashbookCategory;
  /**
   * 부모 없이 구분만 잠그는 추가 모드(예: 정기 발생 제안에서 새 고정 지출 카테고리 만들기).
   * 구분 라디오 대신 잠긴 배지를 보여주고 subGroup은 이 값으로 고정된다.
   */
  lockedSubGroup?: CategorySubGroup;
  /** 추가 모드 초기값(prefill). editingCategory가 있으면 무시된다. */
  initialValues?: CategoryFormInitialValues;
  /** 이 이름들은 저장을 거부한다(내역이 카테고리 이름으로 연결되므로 group 안에서 중복 금지). */
  takenNames?: string[];
  /** 시트 제목 override. */
  title?: string;
  isSubmitting?: boolean;
  /** 자동 기록 기록자 후보(커플 멤버). 정기 발생 섹션에서만 쓰인다. */
  payerOptions?: PayerOption[];
  /** 자동 기록을 켤 때 기본 기록자(현재 사용자 uid). */
  defaultPayerUid?: string;
  onSubmit: (data: FormValues) => Promise<void>;
  onClose: () => void;
  /** 편집 중인 카테고리의 하위 카테고리. 구분을 바꿀 때 함께 옮겨진다고 알려 준다. */
  childCategories?: CashbookCategory[];
  /** 편집 화면 맨 아래의 하위 추가. 하위 카테고리면 넘기지 않는다. 저장하지 않은 수정이 있는지 함께 넘긴다. */
  onAddChild?: (hasUnsavedChanges: boolean) => void;
  /** 편집 화면 맨 아래의 삭제. 끝날 때까지 다시 누를 수 없다. */
  onDelete?: () => Promise<void>;
};

/** 저장하면 지난 내역이나 다른 설정에 생기는 일을 그 칸 밑에 적는다 */
function ImpactNotice({ notes, testId }: { notes: string[]; testId: string }) {
  if (notes.length === 0) return null;
  return (
    <ul
      data-testid={testId}
      aria-live="polite"
      className="space-y-1 break-keep rounded-lg bg-secondary px-3 py-2.5 text-xs text-foreground"
    >
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}

/** 중첩된 정기 발생 오류에서 보여 줄 첫 문구 */
function firstRecurrenceError(errors: FieldErrors<FormValues>): string | undefined {
  return Object.values(errors.recurrence ?? {})
    .map((error) => (typeof error === 'object' && 'message' in error ? error.message : undefined))
    .find((message): message is string => typeof message === 'string');
}

/** 접힌 설정 한 줄: 이름과 지금 값, 누르면 아래로 펼친다 */
function FoldedRow({
  label,
  summary,
  open,
  onOpenChange,
  testId,
  children,
}: {
  label: string;
  summary: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  testId: string;
  children: ReactNode;
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          data-testid={testId}
          className="h-12 w-full justify-between gap-3 rounded-none px-3 font-normal"
        >
          <span className="shrink-0">{label}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            {!open && <span className="truncate">{summary}</span>}
            <ChevronDown
              size={16}
              aria-hidden
              className={cn('shrink-0 transition-transform', open && 'rotate-180')}
            />
          </span>
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="px-3 pb-4 pt-1">{children}</CollapsibleContent>
    </Collapsible>
  );
}

export function CategoryForm({
  group,
  parentCategory,
  editingCategory,
  lockedSubGroup: lockedSubGroupProp,
  initialValues,
  takenNames,
  title,
  isSubmitting,
  payerOptions,
  defaultPayerUid,
  onSubmit,
  onClose,
  childCategories = [],
  onAddChild,
  onDelete,
}: CategoryFormProps) {
  const t = useTranslations('cashbook.categoryForm');
  // 구분을 옮길 때의 안내는 말랑이 확인 카드와 같은 문구를 쓴다
  const tMove = useTranslations('cashbook.assistant.category');
  const labels = useCategoryLabels();
  // 에러 문구·스키마는 로케일(t)이 바뀔 때만 다시 만든다.
  const { msg, schema } = useMemo(() => {
    const msg: CategoryFormMessages = {
      amountInteger: t('amountInteger'),
      autoRecordAmount: t('autoRecordAmount'),
      payerRequired: t('payerRequired'),
      dayRequired: t('dayRequired'),
      weekRequired: t('weekRequired'),
      weekdayRequired: t('weekdayRequired'),
      nameRequired: t('nameRequired'),
      iconRequired: t('iconRequired'),
      subGroupRequired: t('subGroupRequired'),
      descriptionTooLong: t('descriptionTooLong'),
      tooManyExamples: t('tooManyExamples', { max: EXAMPLES_MAX }),
      duplicateName: t('duplicateName'),
    };
    return { msg, schema: buildSchema(msg) };
  }, [t]);
  const subGroups = SUB_GROUPS_BY_GROUP[group];
  const isChildMode = !!parentCategory;
  const lockedSubGroup = parentCategory?.subGroup ?? lockedSubGroupProp;
  const isSubGroupLocked = isChildMode || !!lockedSubGroupProp;
  const prefill = editingCategory ? undefined : initialValues;

  // 내역은 카테고리 이름으로 연결되므로 takenNames(같은 group의 기존 이름)와 겹치면 저장을 거부한다.
  // 편집 중인 카테고리 자신의 이름은 허용.
  const editingName = editingCategory?.name;
  const resolvedSchema = useMemo(
    () =>
      schema.superRefine((val, ctx) => {
        const name = val.name.trim();
        if (takenNames?.some((n) => n === name && n !== editingName)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: msg.duplicateName,
            path: ['name'],
          });
        }
      }),
    [schema, msg.duplicateName, takenNames, editingName]
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(resolvedSchema),
    defaultValues: {
      name: editingCategory?.name ?? prefill?.name ?? '',
      icon: editingCategory?.icon ?? prefill?.icon ?? parentCategory?.icon ?? FALLBACK_ICON,
      color: editingCategory?.color ?? prefill?.color ?? parentCategory?.color ?? COLOR_PRESETS[0],
      // 자식 카테고리는 항상 부모의 구분을 따른다(부모가 잠금값으로 우선).
      subGroup: lockedSubGroup ?? editingCategory?.subGroup ?? DEFAULT_SUB_GROUP[group],
      description: editingCategory?.description ?? prefill?.description ?? '',
      examples: editingCategory?.examples ?? prefill?.examples ?? [],
      recurrence: editingCategory?.recurrence
        ? {
            enabled: editingCategory.recurrence.enabled,
            kind: editingCategory.recurrence.kind,
            dayOfMonth: editingCategory.recurrence.dayOfMonth,
            week: editingCategory.recurrence.week,
            weekday: editingCategory.recurrence.weekday,
            leadDays: editingCategory.recurrence.leadDays,
            expectedAmount: editingCategory.recurrence.expectedAmount ?? null,
            intervalMonths: editingCategory.recurrence.intervalMonths,
            anchorMonth: editingCategory.recurrence.anchorMonth,
            autoRecord: editingCategory.recurrence.autoRecord ?? false,
            payerUid: editingCategory.recurrence.payerUid ?? null,
          }
        : (prefill?.recurrence ?? { enabled: false, kind: 'dayOfMonth' }),
    },
  });

  const currentSubGroup = useWatch({ control: form.control, name: 'subGroup' });
  const [name, icon, color, recurrence, description, examples] = useWatch({
    control: form.control,
    name: ['name', 'icon', 'color', 'recurrence', 'description', 'examples'],
  });
  const { errors, isDirty } = form.formState;
  const [isDeleting, setIsDeleting] = useState(false);
  const formatRecurrence = useFormatRecurrence();
  // 정기 발생 제안에서 왔으면 감지한 값을 바로 확인할 수 있게 펼쳐 둔다
  const [panel, setPanel] = useState<FoldedPanel | null>(
    prefill?.recurrence?.enabled ? 'recurrence' : null
  );
  const panelProps = (key: FoldedPanel) => ({
    open: panel === key,
    onOpenChange: (open: boolean) => setPanel(open ? key : null),
  });

  const schedule = buildRecurrencePayload(recurrence);
  const recurrenceSummary = schedule?.enabled
    ? [
        formatRecurrence(schedule),
        schedule.expectedAmount ? formatCurrency(schedule.expectedAmount) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : t('recurrenceNone');
  const detailsSummary = description.trim() || examples.join(', ') || t('detailsNone');

  const impact = editingCategory
    ? categoryEditImpact(editingCategory, childCategories, {
        name,
        subGroup: currentSubGroup as CategorySubGroup,
      })
    : null;
  const renameNotes = impact?.renamed
    ? [
        t(impact.renamedFromSaving ? 'renameSavingNotice' : 'renameNotice', {
          name: editingCategory!.name,
        }),
        t('renameHow'),
      ]
    : [];
  const moveNotes: string[] = [];
  if (impact?.spendingTotal === 'out') moveNotes.push(tMove('moveToSaving'));
  if (impact?.spendingTotal === 'in') moveNotes.push(tMove('moveFromSaving'));
  if (impact && impact.movedChildNames.length > 0)
    moveNotes.push(tMove('moveChildren', { names: impact.movedChildNames.join(', ') }));
  if (impact?.clearsRecurrence) moveNotes.push(tMove('moveClearsRecurrence'));

  const showRecurrence = RECURRENCE_SUBGROUPS.includes(currentSubGroup as CategorySubGroup);

  const handleSubmit = async (data: FormValues) => {
    try {
      await onSubmit(data);
      onClose();
    } catch {
      // mutation onError에서 toast 처리
    }
  };

  /** 접힌 설정에 오류가 있으면 펼쳐서 보여 준다 */
  const revealErrors = (errors: FieldErrors<FormValues>) => {
    if (errors.name) return;
    if (errors.recurrence) setPanel('recurrence');
    else if (errors.description || errors.examples) setPanel('details');
    else if (errors.icon) setPanel('look');
  };

  return (
    <SheetContent
      side="bottom"
      className="rounded-t-[20px] max-h-[90vh] flex flex-col outline-none"
      data-testid="category-form-sheet"
      onOpenAutoFocus={(event) => {
        // 추가는 이름부터 입력하고, 편집은 키보드가 화면을 가리지 않게 아무 칸도 고르지 않는다
        event.preventDefault();
        if (editingCategory) (event.currentTarget as HTMLElement).focus();
        else form.setFocus('name');
      }}
    >
      <SheetHeader>
        <SheetTitle>
          {title ??
            (editingCategory ? t('editTitle') : isChildMode ? t('addChildTitle') : t('addTitle'))}
        </SheetTitle>
      </SheetHeader>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(handleSubmit, revealErrors)}
          className="flex min-h-0 flex-col"
        >
          <div className="flex min-h-0 flex-col gap-5 overflow-y-auto overflow-x-hidden px-1 pb-4 pt-4">
            {isChildMode && parentCategory && (
              <div className="flex flex-col gap-1.5">
                <Label>{t('parent')}</Label>
                <div
                  data-testid="locked-parent"
                  className="flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-sm text-muted-foreground"
                >
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-md"
                    style={{
                      backgroundColor: parentCategory.color + '20',
                      color: parentCategory.color,
                    }}
                  >
                    <CategoryIcon name={parentCategory.icon} size={14} />
                  </span>
                  <span className="text-foreground">{parentCategory.name}</span>
                  <Badge variant="secondary" className="font-normal">
                    {labels.subGroupShort(parentCategory.subGroup)}
                  </Badge>
                  <Lock size={12} className="ml-auto" />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('name')}</FormLabel>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        data-testid="category-look-trigger"
                        aria-label={t('changeLook')}
                        aria-expanded={panel === 'look'}
                        className="relative h-11 w-11 shrink-0 rounded-xl [&_svg]:size-6"
                        style={{ backgroundColor: color + '20', color }}
                        onClick={() => setPanel(panel === 'look' ? null : 'look')}
                      >
                        <CategoryIcon name={icon} size={24} />
                        <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-border bg-background text-muted-foreground">
                          <ChevronDown
                            aria-hidden
                            className={cn(
                              '!size-3 transition-transform',
                              panel === 'look' && 'rotate-180'
                            )}
                          />
                        </span>
                      </Button>
                      <FormControl>
                        <Input
                          className="h-11"
                          placeholder={
                            isChildMode ? t('namePlaceholderChild') : t(`namePlaceholder.${group}`)
                          }
                          {...field}
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <ImpactNotice notes={renameNotes} testId="category-rename-notice" />

              {panel === 'look' && (
                <div
                  data-testid="category-look-panel"
                  className="flex flex-col gap-4 rounded-xl border border-border p-3"
                >
                  <FormField
                    control={form.control}
                    name="icon"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('icon')}</FormLabel>
                        <FormControl>
                          <IconPicker value={field.value} onChange={field.onChange} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="color"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('color')}</FormLabel>
                        <FormControl>
                          <ColorPicker value={field.value} onChange={field.onChange} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}
            </div>

            {!isChildMode && lockedSubGroupProp && (
              <div className="flex flex-col gap-1.5">
                <Label>{t('subGroup')}</Label>
                <div
                  data-testid="locked-subgroup"
                  className="flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-sm text-muted-foreground"
                >
                  <span className="text-foreground">{labels.subGroup(lockedSubGroupProp)}</span>
                  <Lock size={12} className="ml-auto" />
                </div>
              </div>
            )}

            {!isSubGroupLocked && (
              <FormField
                control={form.control}
                name="subGroup"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('subGroup')}</FormLabel>
                    <FormControl>
                      <RadioGroup
                        value={field.value}
                        onValueChange={field.onChange}
                        className="flex flex-wrap gap-2"
                      >
                        {subGroups.map((sg) => (
                          <div key={sg} className="flex items-center">
                            <RadioGroupItem value={sg} id={sg} className="sr-only" />
                            <Label
                              htmlFor={sg}
                              className={`cursor-pointer rounded-full border px-4 py-2 text-sm transition-colors ${
                                field.value === sg
                                  ? 'bg-primary text-primary-foreground border-primary'
                                  : 'bg-secondary border-border hover:bg-accent'
                              }`}
                            >
                              {labels.subGroup(sg as CategorySubGroup)}
                            </Label>
                          </div>
                        ))}
                      </RadioGroup>
                    </FormControl>
                    <p
                      data-testid="sub-group-hint"
                      className="break-keep text-xs text-muted-foreground"
                    >
                      {t(`subGroupHints.${field.value as CategorySubGroup}`)}
                    </p>
                    <ImpactNotice notes={moveNotes} testId="category-move-notice" />
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <div className="shrink-0 divide-y divide-border overflow-hidden rounded-xl border border-border">
              {showRecurrence && (
                <FoldedRow
                  label={t('recurrence')}
                  summary={recurrenceSummary}
                  testId="category-recurrence-row"
                  {...panelProps('recurrence')}
                >
                  <FormField
                    control={form.control}
                    name="recurrence"
                    render={({ field }) => (
                      <FormItem>
                        {/* 오류가 정기 발생 안쪽 항목(며칠·몇째 주 등)에 달려 FormMessage로는 나오지 않는다 */}
                        {firstRecurrenceError(errors) && (
                          <p role="alert" className="text-sm font-medium text-destructive">
                            {firstRecurrenceError(errors)}
                          </p>
                        )}
                        <FormControl>
                          <RecurringScheduleFields
                            value={field.value}
                            onChange={field.onChange}
                            variant={group === 'income' ? 'income' : 'expense'}
                            payerOptions={payerOptions}
                            defaultPayerUid={defaultPayerUid}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </FoldedRow>
              )}

              <FoldedRow
                label={t('details')}
                summary={detailsSummary}
                testId="category-details-row"
                {...panelProps('details')}
              >
                <div className="flex flex-col gap-4">
                  <p className="break-keep text-xs text-muted-foreground">{t('detailsHint')}</p>
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('description')}</FormLabel>
                        <FormControl>
                          <Input placeholder={t('descriptionPlaceholder')} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="examples"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('examples')}</FormLabel>
                        <ExampleChipList
                          value={field.value}
                          onRemove={(v) => field.onChange(field.value.filter((x) => x !== v))}
                        />
                        <FormControl>
                          <ExampleTagInput
                            value={field.value}
                            onAdd={(v) => field.onChange([...field.value, v])}
                            onRemoveLast={() => field.onChange(field.value.slice(0, -1))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </FoldedRow>
            </div>

            {editingCategory && (onAddChild || onDelete) && (
              <div className="flex justify-center gap-2">
                {onAddChild && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground"
                    data-testid="category-add-child"
                    onClick={() => onAddChild(isDirty)}
                  >
                    <Plus size={16} />
                    {t('addChildTitle')}
                  </Button>
                )}
                {onDelete && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    data-testid="category-delete"
                    disabled={isDeleting}
                    onClick={async () => {
                      setIsDeleting(true);
                      try {
                        await onDelete();
                      } finally {
                        setIsDeleting(false);
                      }
                    }}
                  >
                    <Trash2 size={16} />
                    {t('delete')}
                  </Button>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-border bg-background px-1 pt-3">
            <Button
              type="submit"
              className="w-full"
              disabled={isSubmitting || form.formState.isSubmitting}
            >
              {isSubmitting || form.formState.isSubmitting ? t('saving') : t('save')}
            </Button>
          </div>
        </form>
      </Form>
    </SheetContent>
  );
}
