'use client';

import { useCategoryLabels } from '@/i18n/cashbook-labels';
import { useTranslations } from 'next-intl';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAtomValue } from 'jotai';
import { overlay } from 'overlay-kit';
import { Header, Button, Tabs, TabsList, TabsTrigger, TabsContent, Sheet } from '@uandi/ui';
import { Inbox, Plus } from 'lucide-react';
import { MascotLoader } from '@/components/MascotLoader';
import { userAtom } from '@/stores/auth.store';
import {
  useCashbookCategories,
  filterCategoriesByGroup,
  useAddCategory,
  useUpdateCategory,
  useDeleteCategory,
} from '@/hooks/useCashbookCategories';
import { countEntriesByCategory } from '@/services/cashbook';
import { useCoupleMembers } from '@/hooks/useCoupleMembers';
import { RECURRENCE_SUBGROUPS } from '@/constants/default-categories';
import { CategoryList } from '@/components/cashbook/CategoryList';
import { CategoryForm } from '@/components/cashbook/CategoryForm';
import { buildRecurrencePayload } from '@/utils/recurrence-form';
import { placeNewCategory } from '@/utils/cashbook-category-draft';
import type { CashbookCategory, CategoryGroup } from '@/types';
import { BackButton } from '@/components/shell/BackButton';
import { openConfirmDialog } from '@/components/shell/confirmDialog';
import { trackFeature } from '@/lib/analytics';
import { hasRecurrenceChange } from '@/lib/assistant/recurrence-plan';
import { CASHBOOK_ROUTES } from '@/lib/cashbook-routes';

const TAB_ORDER: CategoryGroup[] = ['income', 'expense'];

export default function CashbookCategoriesPage() {
  // 보고 있는 탭을 URL 쿼리(useSearchParams)로 읽으므로 Suspense 경계가 필요하다
  return (
    <Suspense fallback={<MascotLoader fullScreen />}>
      <CashbookCategoriesPageInner />
    </Suspense>
  );
}

function CashbookCategoriesPageInner() {
  const t = useTranslations('cashbook.categories');
  const labels = useCategoryLabels();
  const router = useRouter();
  const user = useAtomValue(userAtom);
  const coupleId = user?.coupleId ?? null;

  const { data: categories, isLoading } = useCashbookCategories(coupleId);
  // 자동 기록 기록자 후보: 본인은 "나", 짝꿍은 이름(없으면 "짝꿍"). 명세 「UI 구성 6」.
  const { data: members } = useCoupleMembers(coupleId);
  const payerOptions = (members ?? []).map((m) => ({
    uid: m.uid,
    label: m.uid === user?.uid ? t('payerMe') : m.displayName || t('payerPartner'),
  }));
  const addMutation = useAddCategory(coupleId);
  const updateMutation = useUpdateCategory(coupleId);
  const deleteMutation = useDeleteCategory(coupleId);

  // 탭은 URL 쿼리(?group=)에 둔다 — 미분류 화면에 다녀오거나 새로고침해도 보던 탭이 유지된다.
  // 주로 고치는 쪽이 지출이라 기본은 지출.
  const searchParams = useSearchParams();
  const activeTab: CategoryGroup = searchParams.get('group') === 'income' ? 'income' : 'expense';
  const setActiveTab = (group: CategoryGroup) => {
    router.replace(`${CASHBOOK_ROUTES.categories}?group=${group}`, { scroll: false });
  };

  const openForm = (props: {
    group: CategoryGroup;
    parentCategory?: CashbookCategory;
    editingCategory?: CashbookCategory;
  }) => {
    overlay.open(({ isOpen, close, unmount }) => (
      <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
        <CategoryForm
          group={props.group}
          parentCategory={props.parentCategory}
          editingCategory={props.editingCategory}
          takenNames={(categories ?? []).filter((c) => c.group === props.group).map((c) => c.name)}
          payerOptions={payerOptions}
          defaultPayerUid={user?.uid}
          onSubmit={async (data) => {
            if (props.editingCategory) {
              const editSubGroup = data.subGroup as CashbookCategory['subGroup'];
              // 정기 발생은 고정 지출/정기 수입 전용. 변동/비정기로 구분을 바꾸면 함께 해제해
              // 폼에서 보이지도 않는 recurrence가 남아 캘린더·알림에 계속 잡히는 일을 막는다.
              const recurrence = RECURRENCE_SUBGROUPS.includes(editSubGroup)
                ? buildRecurrencePayload(data.recurrence)
                : null;
              await updateMutation.mutateAsync({
                categoryId: props.editingCategory.id,
                data: {
                  name: data.name,
                  icon: data.icon,
                  color: data.color,
                  subGroup: editSubGroup,
                  description: data.description,
                  examples: data.examples,
                  recurrence,
                },
              });
              trackFeature(
                hasRecurrenceChange(props.editingCategory.recurrence, recurrence)
                  ? 'recurrence'
                  : 'category',
                'screen'
              );
              return;
            }

            // 자리(구분·부모·정렬 순서)는 말랑이와 같은 규칙으로 정한다 — 자식은 부모의 구분을 따른다
            const placed = placeNewCategory(categories ?? [], {
              subGroup: data.subGroup as CashbookCategory['subGroup'],
              parentCategoryId: props.parentCategory?.id ?? null,
            });
            if (!placed.ok) throw new Error(placed.error);
            const { placement } = placed;

            const recurrence = RECURRENCE_SUBGROUPS.includes(placement.subGroup)
              ? buildRecurrencePayload(data.recurrence)
              : undefined;

            await addMutation.mutateAsync({
              ...placement,
              name: data.name,
              icon: data.icon,
              color: data.color,
              isDefault: false,
              description: data.description,
              examples: data.examples,
              ...(recurrence !== undefined ? { recurrence } : {}),
            });
            trackFeature(
              hasRecurrenceChange(null, recurrence) ? 'recurrence' : 'category',
              'screen'
            );
          }}
          onClose={() => {
            close();
            setTimeout(unmount, 300);
          }}
        />
      </Sheet>
    ));
  };

  const handleAdd = () => openForm({ group: activeTab });
  const handleEdit = (category: CashbookCategory) => {
    // 자식 카테고리 편집 시 부모를 함께 넘겨 subGroup이 부모에 종속되도록 한다.
    const parentCategory = category.parentCategoryId
      ? (categories ?? []).find((c) => c.id === category.parentCategoryId)
      : undefined;
    openForm({ group: category.group, parentCategory, editingCategory: category });
  };
  const handleAddChild = (parent: CashbookCategory) =>
    openForm({ group: parent.group, parentCategory: parent });

  const handleDelete = async (category: CashbookCategory) => {
    const allCategories = categories ?? [];
    const childCount = allCategories.filter((c) => c.parentCategoryId === category.id).length;

    let usedCount = 0;
    if (coupleId) {
      usedCount = await countEntriesByCategory(coupleId, category.name);
    }

    // 쓰는 곳이 없어도 항상 한 번 묻는다 — 메뉴에서 잘못 눌러 바로 사라지는 일을 막는다.
    const messageLines: string[] = [];
    if (childCount > 0) {
      messageLines.push(t('deleteChildren', { count: childCount }));
    }
    if (usedCount > 0) {
      messageLines.push(t('deleteUsed', { count: usedCount }));
    }
    messageLines.push(t('deleteConfirmNamed', { name: category.name }));

    const confirmed = await openConfirmDialog({
      title: t('deleteTitle'),
      description: messageLines.join(' '),
      cancelLabel: t('cancel'),
      confirmLabel: t('delete'),
    });
    if (!confirmed) return;

    deleteMutation.mutate(category.id);
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        data-testid="categories-header"
        title={t('title')}
        leftSlot={<BackButton fallbackHref="/inner/cashbook/settings" data-testid="header-left" />}
        rightSlot={
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            data-testid="categories-orphans-link"
            aria-label={t('orphansLink')}
            onClick={() => router.push(CASHBOOK_ROUTES.orphanCategories)}
          >
            <Inbox size={20} />
          </Button>
        }
      />

      <main className="flex-1 max-w-md mx-auto w-full px-4 pt-4 pb-20">
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as CategoryGroup)}>
          <TabsList className="w-full">
            {TAB_ORDER.map((group) => (
              <TabsTrigger key={group} value={group} className="flex-1">
                {labels.group(group)}
              </TabsTrigger>
            ))}
          </TabsList>

          {TAB_ORDER.map((group) => (
            <TabsContent key={group} value={group} className="mt-4">
              <CategoryList
                categories={filterCategoriesByGroup(categories, group)}
                group={group}
                isLoading={isLoading}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onAddChild={handleAddChild}
              />
            </TabsContent>
          ))}
        </Tabs>

        <div className="mt-4">
          <Button variant="outline" className="w-full" onClick={handleAdd}>
            <Plus size={16} className="mr-2" />
            {t('add')}
          </Button>
        </div>
      </main>
    </div>
  );
}
