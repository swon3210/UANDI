'use client';

import { useCategoryLabels } from '@/i18n/cashbook-labels';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAtomValue } from 'jotai';
import { overlay } from 'overlay-kit';
import {
  Header,
  Button,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Sheet,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@uandi/ui';
import { Inbox, Plus } from 'lucide-react';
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
import type { CashbookCategory, CategoryGroup } from '@/types';
import { BackButton } from '@/components/shell/BackButton';

const TAB_ORDER: CategoryGroup[] = ['income', 'expense'];

export default function CashbookCategoriesPage() {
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

  const [activeTab, setActiveTab] = useState<CategoryGroup>('income');
  const groupCategories = filterCategoriesByGroup(categories, activeTab);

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
          payerOptions={payerOptions}
          defaultPayerUid={user?.uid}
          onSubmit={async (data) => {
            if (props.editingCategory) {
              const editSubGroup = data.subGroup as CashbookCategory['subGroup'];
              await updateMutation.mutateAsync({
                categoryId: props.editingCategory.id,
                data: {
                  name: data.name,
                  icon: data.icon,
                  color: data.color,
                  subGroup: editSubGroup,
                  description: data.description,
                  examples: data.examples,
                  // 정기 발생은 고정 지출/정기 수입 전용. 변동/비정기로 구분을 바꾸면 함께 해제해
                  // 폼에서 보이지도 않는 recurrence가 남아 캘린더·알림에 계속 잡히는 일을 막는다.
                  recurrence: RECURRENCE_SUBGROUPS.includes(editSubGroup)
                    ? buildRecurrencePayload(data.recurrence)
                    : null,
                },
              });
              return;
            }

            const parent = props.parentCategory;
            const siblingCount = parent
              ? (categories ?? []).filter((c) => c.parentCategoryId === parent.id).length
              : groupCategories.filter((c) => c.parentCategoryId === null).length;
            const addSubGroup = (parent?.subGroup ?? data.subGroup) as CashbookCategory['subGroup'];

            await addMutation.mutateAsync({
              group: props.group,
              subGroup: addSubGroup,
              name: data.name,
              icon: data.icon,
              color: data.color,
              isDefault: false,
              sortOrder: siblingCount,
              parentCategoryId: parent?.id ?? null,
              description: data.description,
              examples: data.examples,
              ...(RECURRENCE_SUBGROUPS.includes(addSubGroup)
                ? { recurrence: buildRecurrencePayload(data.recurrence) }
                : {}),
            });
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

    if (childCount > 0 || usedCount > 0) {
      const messageLines: string[] = [];
      if (childCount > 0) {
        messageLines.push(t('deleteChildren', { count: childCount }));
      }
      if (usedCount > 0) {
        messageLines.push(t('deleteUsed', { count: usedCount }));
      }
      messageLines.push(t('deleteConfirm'));

      const confirmed = await overlay.openAsync<boolean>(({ isOpen, close, unmount }) => (
        <Dialog
          open={isOpen}
          onOpenChange={(open) => {
            if (!open) {
              close(false);
              setTimeout(unmount, 300);
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('deleteTitle')}</DialogTitle>
              <DialogDescription>{messageLines.join(' ')}</DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  close(false);
                  setTimeout(unmount, 300);
                }}
              >
                {t('cancel')}
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  close(true);
                  setTimeout(unmount, 300);
                }}
              >
                {t('delete')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ));

      if (!confirmed) return;
    }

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
            onClick={() => router.push('/inner/cashbook/categories/orphans')}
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
