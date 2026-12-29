'use client';

import { useCategoryLabels } from '@/i18n/cashbook-labels';
import { useTranslations } from 'next-intl';
import { FolderOpen } from 'lucide-react';
import { EmptyState, Skeleton } from '@uandi/ui';
import type { CashbookCategory, CategoryGroup, CategorySubGroup } from '@/types';
import { SUB_GROUPS_BY_GROUP } from '@/constants/default-categories';
import { CategoryItem } from './CategoryItem';
import { CategoryChildChip } from './CategoryChildChip';

type CategoryListProps = {
  categories: CashbookCategory[];
  group: CategoryGroup;
  isLoading?: boolean;
  onEdit: (category: CashbookCategory) => void;
};

function CategoryListSkeleton() {
  return (
    <div className="space-y-4">
      {[0, 1].map((group) => (
        <div key={group}>
          <Skeleton className="mb-1 mx-2 h-3 w-16" />
          <div className="rounded-xl bg-card border border-border divide-y divide-border">
            {[0, 1, 2].map((item) => (
              <div key={item} className="flex items-center gap-3 px-4 py-3">
                <Skeleton className="h-8 w-8 rounded-full" />
                <Skeleton className="h-4 w-24" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function CategoryList({ categories, group, isLoading, onEdit }: CategoryListProps) {
  const t = useTranslations('cashbook.categories');
  const labels = useCategoryLabels();
  const subGroups = SUB_GROUPS_BY_GROUP[group];

  if (isLoading) {
    return <CategoryListSkeleton />;
  }

  if (categories.length === 0) {
    return (
      <EmptyState
        icon={<FolderOpen size={48} className="text-muted-foreground" />}
        title={t('emptyTitle', { group: labels.group(group) })}
        description={t('emptyDescription')}
      />
    );
  }

  const parents = categories.filter((c) => c.parentCategoryId === null);
  const childrenByParent = new Map<string, CashbookCategory[]>();
  for (const c of categories) {
    if (c.parentCategoryId) {
      const list = childrenByParent.get(c.parentCategoryId) ?? [];
      list.push(c);
      childrenByParent.set(c.parentCategoryId, list);
    }
  }

  return (
    <div className="space-y-4">
      {subGroups.map((subGroup) => {
        const parentItems = parents.filter((c) => c.subGroup === subGroup);
        if (parentItems.length === 0) return null;

        return (
          <div key={subGroup}>
            <div
              data-testid={`subgroup-header-${subGroup}`}
              className="mb-1 px-2 text-xs font-medium tracking-wide text-muted-foreground"
            >
              {labels.subGroup(subGroup as CategorySubGroup)}
            </div>
            <div className="overflow-hidden rounded-xl bg-card border border-border divide-y divide-border">
              {parentItems.map((parent) => {
                const children = (childrenByParent.get(parent.id) ?? []).sort(
                  (a, b) => a.sortOrder - b.sortOrder
                );
                return (
                  <CategoryItem key={parent.id} category={parent} onEdit={onEdit}>
                    {children.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pb-3 pl-14 pr-3">
                        {children.map((child) => (
                          <CategoryChildChip key={child.id} category={child} onEdit={onEdit} />
                        ))}
                      </div>
                    )}
                  </CategoryItem>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
