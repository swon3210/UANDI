import {
  collection,
  query,
  where,
  orderBy,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type { CashbookCategory } from '../types';
import { getDefaultCategories, RECURRENCE_SUBGROUPS } from '../constants/default-categories';

export type CashbookCategoryErrorCode =
  | 'CATEGORY_NOT_FOUND'
  | 'PARENT_NOT_FOUND'
  | 'PARENT_IS_CHILD'
  | 'PARENT_GROUP_MISMATCH'
  | 'DUPLICATE_NAME';

/**
 * 카테고리 규칙 위반. 화면·말랑이는 `code`로 사유를 구분해 표시 언어 문구를 고른다
 * (message는 로그용 한국어 설명).
 */
export class CashbookCategoryError extends Error {
  readonly code: CashbookCategoryErrorCode;

  constructor(code: CashbookCategoryErrorCode, message: string) {
    super(message);
    this.name = 'CashbookCategoryError';
    this.code = code;
  }
}

function categoriesCol(db: Firestore, coupleId: string) {
  return collection(db, `couples/${coupleId}/cashbookCategories`);
}

export async function getCategories(db: Firestore, coupleId: string): Promise<CashbookCategory[]> {
  const q = query(categoriesCol(db, coupleId), orderBy('group'), orderBy('sortOrder'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as CashbookCategory);
}

async function getCategoryById(
  db: Firestore,
  coupleId: string,
  categoryId: string
): Promise<CashbookCategory | null> {
  const ref = doc(db, `couples/${coupleId}/cashbookCategories/${categoryId}`);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as CashbookCategory;
}

async function getChildCategories(
  db: Firestore,
  coupleId: string,
  parentCategoryId: string
): Promise<CashbookCategory[]> {
  const q = query(categoriesCol(db, coupleId), where('parentCategoryId', '==', parentCategoryId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as CashbookCategory);
}

/**
 * 같은 group(수입/지출) 안에서 같은 이름을 쓰는 카테고리를 찾는다.
 * 내역은 카테고리를 이름으로 가리키므로 구분(subGroup)·부모가 달라도 이름은 group 안에서 하나여야 한다.
 */
async function findByNameInGroup(
  db: Firestore,
  coupleId: string,
  name: string,
  group: CashbookCategory['group'],
  excludeId?: string
): Promise<CashbookCategory | null> {
  // 이름 일치 문서만 읽는다(커플당 많아야 몇 개).
  const q = query(categoriesCol(db, coupleId), where('name', '==', name));
  const snap = await getDocs(q);
  for (const d of snap.docs) {
    const c = { id: d.id, ...d.data() } as CashbookCategory;
    if (c.id !== excludeId && c.group === group) return c;
  }
  return null;
}

export async function addCategory(
  db: Firestore,
  coupleId: string,
  data: Omit<CashbookCategory, 'id' | 'coupleId' | 'createdAt'>
): Promise<string> {
  const parentCategoryId = data.parentCategoryId ?? null;

  if (parentCategoryId !== null) {
    const parent = await getCategoryById(db, coupleId, parentCategoryId);
    if (!parent) {
      throw new CashbookCategoryError('PARENT_NOT_FOUND', '부모 카테고리를 찾을 수 없습니다');
    }
    if (parent.parentCategoryId !== null) {
      throw new CashbookCategoryError(
        'PARENT_IS_CHILD',
        '자식 카테고리 아래에는 카테고리를 추가할 수 없습니다'
      );
    }
    if (parent.group !== data.group || parent.subGroup !== data.subGroup) {
      throw new CashbookCategoryError(
        'PARENT_GROUP_MISMATCH',
        '자식 카테고리는 부모와 동일한 group/subGroup이어야 합니다'
      );
    }
  }

  if (await findByNameInGroup(db, coupleId, data.name, data.group)) {
    throw new CashbookCategoryError('DUPLICATE_NAME', '이미 같은 이름의 카테고리가 있습니다');
  }

  const docRef = await addDoc(categoriesCol(db, coupleId), {
    ...data,
    parentCategoryId,
    description: data.description ?? '',
    examples: data.examples ?? [],
    coupleId,
    createdAt: Timestamp.now(),
  });
  return docRef.id;
}

/**
 * 카테고리를 고친다. 구분(subGroup)을 바꾸면 하위 카테고리도 같은 구분으로 함께 바꾼다 —
 * 하위는 부모의 구분을 물려받는다. 새 구분에 정기 발생을 둘 수 없으면 하위의 정기 발생도 지운다.
 */
export async function updateCategory(
  db: Firestore,
  coupleId: string,
  categoryId: string,
  data: Partial<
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
  >
): Promise<void> {
  if (data.name !== undefined) {
    const current = await getCategoryById(db, coupleId, categoryId);
    if (!current) {
      throw new CashbookCategoryError('CATEGORY_NOT_FOUND', '카테고리를 찾을 수 없습니다');
    }
    // 이름을 실제로 바꿀 때만 검사한다 — 예전 데이터에 남은 중복 이름 카테고리도 다른 필드는 고칠 수 있어야 한다.
    if (
      data.name !== current.name &&
      (await findByNameInGroup(db, coupleId, data.name, current.group, categoryId))
    ) {
      throw new CashbookCategoryError('DUPLICATE_NAME', '이미 같은 이름의 카테고리가 있습니다');
    }
  }

  const ref = doc(db, `couples/${coupleId}/cashbookCategories/${categoryId}`);
  const { subGroup } = data;
  const staleChildren =
    subGroup === undefined
      ? []
      : (await getChildCategories(db, coupleId, categoryId)).filter((c) => c.subGroup !== subGroup);
  if (subGroup === undefined || staleChildren.length === 0) {
    await updateDoc(ref, data);
    return;
  }

  const batch = writeBatch(db);
  batch.update(ref, data);
  for (const child of staleChildren) {
    batch.update(doc(db, `couples/${coupleId}/cashbookCategories/${child.id}`), {
      subGroup,
      ...(child.recurrence && !RECURRENCE_SUBGROUPS.includes(subGroup) ? { recurrence: null } : {}),
    });
  }
  await batch.commit();
}

export async function deleteCategory(
  db: Firestore,
  coupleId: string,
  categoryId: string
): Promise<void> {
  const children = await getChildCategories(db, coupleId, categoryId);

  if (children.length === 0) {
    const ref = doc(db, `couples/${coupleId}/cashbookCategories/${categoryId}`);
    await deleteDoc(ref);
    return;
  }

  const batch = writeBatch(db);
  for (const child of children) {
    batch.delete(doc(db, `couples/${coupleId}/cashbookCategories/${child.id}`));
  }
  batch.delete(doc(db, `couples/${coupleId}/cashbookCategories/${categoryId}`));
  await batch.commit();
}

/** 기본 카테고리를 깐다. locale 은 커플을 만드는 사람의 표시 언어(영어면 영어 이름) */
export async function initDefaultCategories(
  db: Firestore,
  coupleId: string,
  locale: 'ko' | 'en' = 'ko'
): Promise<void> {
  const batch = writeBatch(db);

  for (const cat of getDefaultCategories(locale)) {
    const ref = doc(categoriesCol(db, coupleId));
    batch.set(ref, {
      ...cat,
      coupleId,
      isDefault: true,
      parentCategoryId: null,
      createdAt: Timestamp.now(),
    });
  }

  await batch.commit();
}
