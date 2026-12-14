'use client';

import { useTranslations } from 'next-intl';
import { useCategoryLabels } from '@/i18n/cashbook-labels';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAtomValue } from 'jotai';
import { overlay } from 'overlay-kit';
import dayjs from 'dayjs';
import { Timestamp } from 'firebase/firestore';
import { toast } from 'sonner';
import { Plus, MoreVertical, FolderOpen } from 'lucide-react';
import {
  Header,
  Button,
  EmptyState,
  Sheet,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  cn,
} from '@uandi/ui';
import { userAtom } from '@/stores/auth.store';
import { useCashbookCategories, filterCategoriesByGroup } from '@/hooks/useCashbookCategories';
import {
  useAnnualPlan,
  useAnnualPlanItems,
  useUpsertPlanItem,
  useUpdatePlanItemAmount,
  useDeletePlanItem,
  filterItemsByGroup,
} from '@/hooks/useAnnualPlan';
import { planItemId, spreadAnnualEvenly } from '@/services/annual-plan';
import {
  CASHBOOK_ROUTES,
  PLAN_ITEMS_EDIT_PARAM,
  buildPlanItemsHref,
  buildPlanWizardHref,
} from '@/lib/cashbook-routes';
import { BackButton } from '@/components/shell/BackButton';
import { GOAL_CATEGORY_BY_KEY, type GoalCategoryKey } from '@/constants/goal-categories';
import { CategoryIcon } from '@/components/cashbook/CategoryIcon';
import { AnnualPlanItemForm } from '@/components/cashbook/AnnualPlanItemForm';
import { formatMoneyShort } from '@/utils/currency';
import { MascotLoader } from '@/components/MascotLoader';
import type { AnnualPlanItem, CashbookCategory, CategorySubGroup } from '@/types';

const VALID_GROUPS: GoalCategoryKey[] = ['income', 'expense'];
const ANNUAL_MAIN = CASHBOOK_ROUTES.annualPlan;
const WIZARD_INTRO = buildPlanWizardHref();

export default function AnnualPlanItemsPage() {
  return (
    <Suspense fallback={<MascotLoader fullScreen />}>
      <ItemsPageInner />
    </Suspense>
  );
}

function ItemsPageInner() {
  const t = useTranslations('cashbook.goals.items');
  const tGoals = useTranslations('cashbook.goals');
  const labels = useCategoryLabels();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawGroup = searchParams.get('group');
  const groupKey = (VALID_GROUPS as string[]).includes(rawGroup ?? '')
    ? (rawGroup as GoalCategoryKey)
    : null;

  const user = useAtomValue(userAtom);
  const coupleId = user?.coupleId ?? null;
  const year = dayjs().year();

  const { data: plan, isPending: planPending } = useAnnualPlan(coupleId, year);
  const { data: categories, isPending: catPending } = useCashbookCategories(coupleId);
  const { data: items, isPending: itemsPending } = useAnnualPlanItems(coupleId, plan?.id ?? null);

  const upsertMutation = useUpsertPlanItem(coupleId, plan?.id ?? null);
  const updateMutation = useUpdatePlanItemAmount(coupleId, plan?.id ?? null);
  const deleteMutation = useDeletePlanItem(coupleId, plan?.id ?? null);

  useEffect(() => {
    if (!coupleId) return;
    if (groupKey === null) {
      router.replace(ANNUAL_MAIN);
      return;
    }
    if (planPending) return;
    if (!plan) {
      router.replace(WIZARD_INTRO);
    }
  }, [coupleId, groupKey, plan, planPending, router]);

  const groupCategories = useMemo(
    () => (groupKey ? filterCategoriesByGroup(categories, groupKey) : []),
    [categories, groupKey]
  );
  const categoryById = useMemo(
    () => new Map(groupCategories.map((c) => [c.id, c])),
    [groupCategories]
  );
  const groupItems = useMemo(
    () => (groupKey ? filterItemsByGroup(items, groupKey) : []),
    [items, groupKey]
  );

  const sortedRows = useMemo(() => {
    return groupItems
      .map((it) => ({ item: it, category: categoryById.get(it.categoryId) ?? null }))
      .filter((r): r is { item: AnnualPlanItem; category: CashbookCategory } => !!r.category)
      .sort((a, b) => {
        if (a.category.subGroup !== b.category.subGroup) {
          return a.category.subGroup.localeCompare(b.category.subGroup);
        }
        return a.category.sortOrder - b.category.sortOrder;
      });
  }, [groupItems, categoryById]);

  const total = useMemo(() => groupItems.reduce((s, it) => s + it.annualAmount, 0), [groupItems]);

  const availableCategories = useMemo(() => {
    const used = new Set(groupItems.map((it) => it.categoryId));
    return groupCategories.filter((c) => !used.has(c.id));
  }, [groupCategories, groupItems]);

  const rowsBySubGroup = useMemo(() => {
    const map = new Map<string, typeof sortedRows>();
    for (const row of sortedRows) {
      const arr = map.get(row.category.subGroup) ?? [];
      arr.push(row);
      map.set(row.category.subGroup, arr);
    }
    return map;
  }, [sortedRows]);

  const openItemForm = (existing?: AnnualPlanItem) => {
    if (!plan || !coupleId) return;
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <AnnualPlanItemForm
          editingItem={existing}
          editingCategory={existing ? (categoryById.get(existing.categoryId) ?? null) : null}
          availableCategories={availableCategories}
          onSubmit={async (data) => {
            const spread = spreadAnnualEvenly(data.annualAmount);
            if (existing) {
              await updateMutation.mutateAsync({
                itemId: existing.id,
                data: spread,
              });
              toast.success(t('updated'));
              return;
            }
            if (!data.categoryId) return;
            const category = groupCategories.find((c) => c.id === data.categoryId);
            if (!category) return;
            const itemId = planItemId(plan.id, category.id);
            await upsertMutation.mutateAsync({
              itemId,
              data: {
                planId: plan.id,
                coupleId,
                categoryId: category.id,
                group: category.group,
                subGroup: category.subGroup,
                monthlyAmounts: spread.monthlyAmounts,
                inputMode: 'regular',
                baseMonthlyAmount: spread.baseMonthlyAmount,
                annualAmount: spread.annualAmount,
                ownerUid: null,
                updatedAt: Timestamp.now(),
              },
            });
            toast.success(t('added'));
          }}
          onClose={() => {
            close();
            setTimeout(unmount, 300);
          }}
        />
      </Sheet>
    ));
  };

  // 대시보드 예산 진행의 "예산 수정"(?edit=카테고리 id)으로 오면 그 항목의 편집 시트를 1회 연다 — 일회성 URL 트리거
  const editLinkHandledRef = useRef(false);
  useEffect(() => {
    if (editLinkHandledRef.current) return;
    const editCategoryId = searchParams.get(PLAN_ITEMS_EDIT_PARAM);
    if (!editCategoryId || !groupKey || !plan || !categories || !items) return;
    editLinkHandledRef.current = true;
    // 새로고침·뒤로가기로 시트가 다시 열리지 않게 쿼리를 지운다
    window.history.replaceState(null, '', buildPlanItemsHref(groupKey));
    const target = groupItems.find((it) => it.categoryId === editCategoryId);
    if (target) openItemForm(target);
    // openItemForm은 매 렌더 새로 만들어져 deps에서 뺀다(일회성 가드로 충분)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, groupKey, plan, categories, items, groupItems]);

  if (
    groupKey === null ||
    planPending ||
    catPending ||
    !plan ||
    !categories ||
    (!!plan && itemsPending)
  ) {
    return <MascotLoader fullScreen />;
  }

  const theme = GOAL_CATEGORY_BY_KEY[groupKey];

  const handleDelete = (item: AnnualPlanItem, categoryName: string) => {
    overlay.open(({ isOpen, close, unmount }) => (
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) {
            close();
            setTimeout(unmount, 300);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('deleteTitle')}</DialogTitle>
            <DialogDescription>{t('deleteDescription', { name: categoryName })}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                close();
                setTimeout(unmount, 300);
              }}
            >
              {t('cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                await deleteMutation.mutateAsync(item.id);
                close();
                setTimeout(unmount, 300);
                toast.success(t('deleted'));
              }}
            >
              {t('delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ));
  };

  return (
    <div className="flex min-h-screen flex-col bg-stone-50">
      <Header
        data-testid="annual-plan-items-header"
        title={t('title', { label: tGoals(`${theme.key}.label`) })}
        leftSlot={
          // 대시보드에서 바로 왔으면 대시보드로, 직접 진입이면 예산 메인으로
          <BackButton fallbackHref={ANNUAL_MAIN} data-testid="annual-plan-items-back" />
        }
        rightSlot={
          availableCategories.length > 0 ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              data-testid="annual-plan-items-add"
              aria-label={t('add')}
              onClick={() => openItemForm()}
            >
              <Plus size={18} />
            </Button>
          ) : null
        }
      />

      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-20">
        <div className="mb-4 rounded-2xl border border-stone-200 bg-card p-4">
          <div className="text-xs text-stone-500">{tGoals(`${theme.key}.goalLabel`)}</div>
          <div
            className={cn('mt-1 text-2xl font-bold tabular-nums', theme.accentClass)}
            data-testid="annual-plan-items-total"
          >
            {formatMoneyShort(total)}
          </div>
          <div className="mt-0.5 text-xs text-stone-400">
            {tGoals('itemCount', { count: groupItems.length })}
          </div>
        </div>

        {sortedRows.length === 0 ? (
          <EmptyState
            icon={<FolderOpen size={36} />}
            title={t('emptyTitle')}
            description={t('emptyDescription')}
          />
        ) : (
          <div className="space-y-5">
            {Array.from(rowsBySubGroup.entries()).map(([subGroup, rows]) => (
              <section key={subGroup}>
                <div
                  className="mb-2 px-1 text-[12px] font-semibold text-stone-500"
                  data-testid={`plan-items-subgroup-${subGroup}`}
                >
                  {labels.subGroup(subGroup as CategorySubGroup)}
                </div>
                <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-card">
                  {rows.map(({ item, category }) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 px-3 py-3"
                      data-testid={`plan-item-row-${category.name}`}
                    >
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-lg"
                        style={{
                          backgroundColor: category.color + '20',
                          color: category.color,
                        }}
                      >
                        <CategoryIcon name={category.icon} size={18} />
                      </span>
                      <div className="min-w-0 flex-1 truncate text-[14px] font-medium text-stone-900">
                        {category.name}
                      </div>
                      <div
                        className={cn('text-[14px] font-semibold tabular-nums', theme.accentClass)}
                        data-testid={`plan-item-row-${category.name}-amount`}
                      >
                        {formatMoneyShort(item.annualAmount)}
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label={t('more')}
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openItemForm(item)}>
                            {t('edit')}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => handleDelete(item, category.name)}
                          >
                            {t('delete')}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
