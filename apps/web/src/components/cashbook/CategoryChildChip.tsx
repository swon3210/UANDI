'use client';

import { Button } from '@uandi/ui';
import type { CashbookCategory } from '@/types';
import { CategoryIcon } from './CategoryIcon';
import { RecurringBadge } from './RecurringBadge';

type CategoryChildChipProps = {
  category: CashbookCategory;
  onEdit: (category: CashbookCategory) => void;
};

/** 하위 카테고리 칩. 누르면 편집을 연다. */
export function CategoryChildChip({ category, onEdit }: CategoryChildChipProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      data-testid={`category-child-${category.name}`}
      className="h-8 gap-1.5 rounded-full px-2.5 font-normal"
      onClick={() => onEdit(category)}
    >
      <span style={{ color: category.color }}>
        <CategoryIcon name={category.icon} size={14} />
      </span>
      {category.name}
      <RecurringBadge schedule={category.recurrence} />
    </Button>
  );
}
