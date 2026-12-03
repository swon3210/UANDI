import {
  getCategories as _getCategories,
  addCategory as _addCategory,
  updateCategory as _updateCategory,
  deleteCategory as _deleteCategory,
  initDefaultCategories as _initDefaultCategories,
} from '@uandi/cashbook-core';
import type { CashbookCategory } from '@/types';
import { getDb } from '@/lib/firebase/config';
import { getActiveLocale } from '@/lib/locale';

export async function getCategories(coupleId: string): Promise<CashbookCategory[]> {
  return _getCategories(getDb(), coupleId);
}

export async function addCategory(
  coupleId: string,
  data: Omit<CashbookCategory, 'id' | 'coupleId' | 'createdAt'>
): Promise<string> {
  return _addCategory(getDb(), coupleId, data);
}

/** 수정할 수 있는 카테고리 필드. group·parentCategoryId는 만든 뒤 바꿀 수 없다. */
export type CategoryUpdate = Partial<
  Pick<
    CashbookCategory,
    | 'name'
    | 'icon'
    | 'color'
    | 'subGroup'
    | 'sortOrder'
    | 'description'
    | 'examples'
    | 'recurrence'
    | 'recurrenceSuggestionDismissed'
  >
>;

export async function updateCategory(
  coupleId: string,
  categoryId: string,
  data: CategoryUpdate
): Promise<void> {
  return _updateCategory(getDb(), coupleId, categoryId, data);
}

export async function deleteCategory(coupleId: string, categoryId: string): Promise<void> {
  return _deleteCategory(getDb(), coupleId, categoryId);
}

/** 기본 카테고리를 지금 표시 언어로 깐다(docs/10-i18n.md 「기본 카테고리」) */
export async function initDefaultCategories(coupleId: string): Promise<void> {
  return _initDefaultCategories(getDb(), coupleId, getActiveLocale());
}
