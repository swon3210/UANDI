'use client';

import { Button } from '@uandi/ui';
import { ChevronRight } from 'lucide-react';
import type { CashbookCategory } from '@/types';
import { CategoryIcon } from './CategoryIcon';
import { RecurringBadge } from './RecurringBadge';

type CategoryItemProps = {
  category: CashbookCategory;
  onEdit: (category: CashbookCategory) => void;
  /** 하위 카테고리 칩 */
  children?: React.ReactNode;
};

/** 목록 한 줄. 누르면 편집을 연다 — 하위 추가·삭제는 편집 화면 아래에 있다. */
export function CategoryItem({ category, onEdit, children }: CategoryItemProps) {
  return (
    <div data-testid={`category-item-${category.name}`}>
      <Button
        type="button"
        variant="ghost"
        className="h-12 w-full justify-start gap-3 rounded-none px-3"
        onClick={() => onEdit(category)}
      >
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg [&_svg]:!size-5"
          style={{ backgroundColor: category.color + '20', color: category.color }}
        >
          <CategoryIcon name={category.icon} size={20} />
        </span>
        <span className="min-w-0 flex-1 truncate text-left text-base font-medium">
          {category.name}
        </span>
        <RecurringBadge schedule={category.recurrence} />
        <ChevronRight size={16} aria-hidden className="shrink-0 text-muted-foreground" />
      </Button>
      {children}
    </div>
  );
}
