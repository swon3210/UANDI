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
  Timestamp,
  type Firestore,
} from 'firebase/firestore';
import dayjs from 'dayjs';
import type { CashbookEntry, NewCashbookEntry } from '../types';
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
