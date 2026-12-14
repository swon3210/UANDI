import {
  collection,
  query,
  where,
  orderBy,
  getDoc,
  getDocs,
  getCountFromServer,
  limit,
  addDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  doc,
  writeBatch,
  runTransaction,
  Timestamp,
  type Firestore,
} from 'firebase/firestore';
import dayjs from 'dayjs';
import type { CashbookEntry, EntrySplitPart, NewCashbookEntry } from '../types';
import { toWonAmount } from '../utils/currency';

const MAX_BATCH_WRITES = 500;

function entriesCol(db: Firestore, coupleId: string) {
  return collection(db, `couples/${coupleId}/cashbookEntries`);
}

/** @param month 0-indexed (0 = 1월). dayjs().month() 값을 그대로 전달. */
export async function getMonthlyEntries(
  db: Firestore,
  coupleId: string,
  year: number,
  month: number
): Promise<CashbookEntry[]> {
  const start = dayjs().year(year).month(month).startOf('month').toDate();
  const end = dayjs().year(year).month(month).endOf('month').toDate();
  return getEntriesInRange(db, coupleId, start, end);
}

export async function getEntriesInRange(
  db: Firestore,
  coupleId: string,
  start: Date,
  end: Date
): Promise<CashbookEntry[]> {
  const q = query(
    entriesCol(db, coupleId),
    where('date', '>=', Timestamp.fromDate(start)),
    where('date', '<=', Timestamp.fromDate(end)),
    orderBy('date', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const entry = { id: d.id, ...d.data() } as CashbookEntry;
    // 과거에 소수 금액으로 저장된 내역도 합산·표기에서 원 단위로 다룬다.
    return { ...entry, amount: toWonAmount(entry.amount) };
  });
}

/**
 * 가장 최근 내역의 날짜를 돌려준다(없으면 null).
 * "마지막 내역 기준 N개월" 같은 창(window)의 기준점으로 쓴다 — 오늘 기준이 아니라서
 * 입력이 오래 끊겨 있어도 과거 패턴을 계속 참고할 수 있다.
 */
export async function getLatestEntryDate(db: Firestore, coupleId: string): Promise<Date | null> {
  const q = query(entriesCol(db, coupleId), orderBy('date', 'desc'), limit(1));
  const snap = await getDocs(q);
  const first = snap.docs[0];
  if (!first) return null;
  return (first.data() as CashbookEntry).date.toDate();
}

/**
 * 새 내역으로 저장할 필드만 골라 낸다.
 * 보안 규칙이 필드를 검사하지 않으므로, 호출 측(폼·AI 파싱·말랑이)이 넘긴 객체에 다른 키가
 * 섞여 있어도 문서에 쓰이지 않게 여기서 막는다.
 */
function toEntryDocFields(data: NewCashbookEntry) {
  return {
    createdBy: data.createdBy,
    type: data.type,
    amount: toWonAmount(data.amount),
    category: data.category,
    description: data.description,
    date: data.date,
    ...(data.autoRecord ? { autoRecord: data.autoRecord } : {}),
    ...(data.categorySource ? { categorySource: data.categorySource } : {}),
    ...(data.splitGroup
      ? { splitGroup: { id: data.splitGroup.id, total: toWonAmount(data.splitGroup.total) } }
      : {}),
  };
}

export async function addEntry(
  db: Firestore,
  coupleId: string,
  data: NewCashbookEntry
): Promise<string> {
  const docRef = await addDoc(entriesCol(db, coupleId), {
    ...toEntryDocFields(data),
    coupleId,
    createdAt: Timestamp.now(),
  });
  return docRef.id;
}

/**
 * 내역 여러 건을 한 번에 저장하고, 넘긴 순서대로 새 문서 id를 돌려준다.
 * 저장한 내역을 바로 되돌리거나 고쳐야 하는 호출 측(말랑이 대화)이 쓴다.
 */
export async function addEntriesReturningIds(
  db: Firestore,
  coupleId: string,
  entries: NewCashbookEntry[]
): Promise<string[]> {
  if (entries.length === 0) return [];
  const createdAt = Timestamp.now();
  const ids: string[] = [];
  // Firestore writeBatch는 한 번에 최대 500건. 스크린샷 다건 파싱은 이를 넘을 수 있어 분할한다.
  for (let i = 0; i < entries.length; i += MAX_BATCH_WRITES) {
    const batch = writeBatch(db);
    for (const data of entries.slice(i, i + MAX_BATCH_WRITES)) {
      const ref = doc(entriesCol(db, coupleId));
      batch.set(ref, { ...toEntryDocFields(data), coupleId, createdAt });
      ids.push(ref.id);
    }
    await batch.commit();
  }
  return ids;
}

/** @returns 저장한 건수 */
export async function addEntries(
  db: Firestore,
  coupleId: string,
  entries: NewCashbookEntry[]
): Promise<number> {
  return (await addEntriesReturningIds(db, coupleId, entries)).length;
}

/** 내역 1건 조회. 없으면 null */
export async function getEntry(
  db: Firestore,
  coupleId: string,
  entryId: string
): Promise<CashbookEntry | null> {
  const ref = doc(db, `couples/${coupleId}/cashbookEntries/${entryId}`);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const entry = { id: snap.id, ...snap.data() } as CashbookEntry;
  return { ...entry, amount: toWonAmount(entry.amount) };
}

export async function updateEntry(
  db: Firestore,
  coupleId: string,
  entryId: string,
  data: Partial<Pick<CashbookEntry, 'type' | 'amount' | 'category' | 'description' | 'date'>>,
  options: {
    /** 사용자가 카테고리를 바꿨으면 true — AI 출처 표시(categorySource)를 지워 사용자가 정한 내역으로 만든다. */
    clearCategorySource?: boolean;
  } = {}
): Promise<void> {
  const ref = doc(db, `couples/${coupleId}/cashbookEntries/${entryId}`);
  await updateDoc(ref, {
    ...data,
    ...(data.amount === undefined ? {} : { amount: toWonAmount(data.amount) }),
    ...(options.clearCategorySource ? { categorySource: deleteField() } : {}),
  });
}

export async function deleteEntry(db: Firestore, coupleId: string, entryId: string): Promise<void> {
  const ref = doc(db, `couples/${coupleId}/cashbookEntries/${entryId}`);
  await deleteDoc(ref);
}

export type SplitEntryErrorCode =
  | 'SPLIT_TOO_FEW_PARTS'
  | 'SPLIT_INVALID_PART'
  | 'SPLIT_SUM_MISMATCH'
  // 나누려는 사이 원본이 지워졌거나(짝꿍이 삭제·이미 나눔) 금액이 바뀌었다
  | 'SPLIT_ORIGINAL_CHANGED';

/**
 * 나누기 조각이 저장할 수 있는 모양인지 본다. 문제가 없으면 null.
 * 조각은 2개 이상, 카테고리가 있고 금액은 0보다 큰 정수, 합은 원래 금액과 같아야 한다.
 */
export function validateSplitParts(
  originalAmount: number,
  parts: EntrySplitPart[]
): SplitEntryErrorCode | null {
  if (parts.length < 2) return 'SPLIT_TOO_FEW_PARTS';
  if (parts.some((p) => !p.category.trim() || !Number.isInteger(p.amount) || p.amount <= 0)) {
    return 'SPLIT_INVALID_PART';
  }
  const sum = parts.reduce((acc, p) => acc + p.amount, 0);
  return sum === toWonAmount(originalAmount) ? null : 'SPLIT_SUM_MISMATCH';
}

/**
 * 내역 1건을 카테고리별 여러 건으로 바꾼다(docs/pages/inner/cashbook-split.md).
 * 원본 삭제와 새 내역 생성을 한 batch로 처리해 중간 상태가 남지 않는다.
 *
 * 새 내역은 원본의 구분·날짜·메모·작성자·생성 시각을 물려받고 카테고리와 금액만 다르다.
 * 같은 묶음(splitGroup)으로 이어 두며, 이미 나눈 내역을 다시 나누면 원래 묶음을 그대로 잇는다.
 * categorySource는 남기지 않는다 — 사용자가 정한 카테고리다.
 *
 * @returns 새 내역의 id (parts와 같은 순서)
 * @throws SplitEntryErrorCode를 message로 가진 Error
 */
export async function splitEntry(
  db: Firestore,
  coupleId: string,
  original: CashbookEntry,
  parts: EntrySplitPart[]
): Promise<string[]> {
  const error = validateSplitParts(original.amount, parts);
  if (error) throw new Error(error);

  const splitGroup = original.splitGroup ?? {
    id: doc(entriesCol(db, coupleId)).id,
    total: toWonAmount(original.amount),
  };
  const originalRef = doc(db, `couples/${coupleId}/cashbookEntries/${original.id}`);
  const refs = parts.map(() => doc(entriesCol(db, coupleId)));
  // 화면이 들고 있던 내역이 지금도 그대로일 때만 나눈다. 그냥 지우고 만들면, 그 사이 짝꿍이
  // 지웠거나 다른 기기에서 이미 나눈 내역에 대해 조각이 한 번 더 생겨 금액이 두 배가 된다.
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(originalRef);
    if (!snap.exists() || toWonAmount(snap.data().amount) !== toWonAmount(original.amount)) {
      throw new Error('SPLIT_ORIGINAL_CHANGED' satisfies SplitEntryErrorCode);
    }
    tx.delete(originalRef);
    parts.forEach((part, i) => {
      tx.set(refs[i], {
        ...toEntryDocFields({
          createdBy: original.createdBy,
          type: original.type,
          amount: part.amount,
          category: part.category.trim(),
          description: original.description ?? '',
          date: original.date,
          splitGroup,
        }),
        coupleId,
        createdAt: original.createdAt ?? Timestamp.now(),
      });
    });
  });
  return refs.map((ref) => ref.id);
}

export async function countEntriesByCategory(
  db: Firestore,
  coupleId: string,
  categoryName: string
): Promise<number> {
  const q = query(entriesCol(db, coupleId), where('category', '==', categoryName));
  const snap = await getCountFromServer(q);
  return snap.data().count;
}

const BULK_WRITE_CHUNK = 500;

export async function bulkUpdateEntriesCategory(
  db: Firestore,
  coupleId: string,
  entryIds: string[],
  newCategoryName: string
): Promise<number> {
  if (entryIds.length === 0) return 0;
  for (let i = 0; i < entryIds.length; i += BULK_WRITE_CHUNK) {
    const chunk = entryIds.slice(i, i + BULK_WRITE_CHUNK);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.update(doc(db, `couples/${coupleId}/cashbookEntries/${id}`), {
        category: newCategoryName,
        // 사용자가 직접 옮긴 것이므로 AI 출처 표시를 지운다(이후 힌트는 이 카테고리를 배운다)
        categorySource: deleteField(),
      });
    }
    await batch.commit();
  }
  return entryIds.length;
}
