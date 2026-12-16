import {
  getMonthlyEntries as _getMonthlyEntries,
  getEntriesInRange as _getEntriesInRange,
  getLatestEntryDate as _getLatestEntryDate,
  addEntry as _addEntry,
  addEntries as _addEntries,
  addEntriesReturningIds as _addEntriesReturningIds,
  updateEntry as _updateEntry,
  deleteEntry as _deleteEntry,
  countEntriesByCategory as _countEntriesByCategory,
  bulkUpdateEntriesCategory as _bulkUpdateEntriesCategory,
  splitEntry as _splitEntry,
} from '@uandi/cashbook-core';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  type Unsubscribe,
} from 'firebase/firestore';
import type { CashbookEntry, EntrySplitPart, NewCashbookEntry } from '@/types';
import { getDb } from '@/lib/firebase/config';
import {
  annotateDuplicates,
  duplicateScopeRange,
  type DuplicateCandidate,
  type DuplicateMatch,
} from '@/utils/cashbook-duplicate';
import { entryDraftSchema, toNewEntry, type EntryDraft } from '@/utils/cashbook-entry-draft';

/** @param month 0-indexed (0 = 1월). dayjs().month() 값을 그대로 전달. */
export async function getMonthlyEntries(
  coupleId: string,
  year: number,
  month: number
): Promise<CashbookEntry[]> {
  return _getMonthlyEntries(getDb(), coupleId, year, month);
}

export async function getEntriesInRange(
  coupleId: string,
  start: Date,
  end: Date
): Promise<CashbookEntry[]> {
  return _getEntriesInRange(getDb(), coupleId, start, end);
}

export async function getLatestEntryDate(coupleId: string): Promise<Date | null> {
  return _getLatestEntryDate(getDb(), coupleId);
}

/**
 * 가장 최근에 만들어진 내역 1건을 실시간으로 구독한다(없으면 null).
 * 기간 내역 전체를 실시간으로 받는 대신, 최신 1건의 변화를 신호로 삼아 쿼리를 무효화하는 데 쓴다
 * (`CashbookLiveSync`). hasPendingWrites는 내 로컬 쓰기(서버 확정 전)를 구분하기 위해 함께 넘긴다.
 */
export function subscribeToLatestEntry(
  coupleId: string,
  onChange: (latest: CashbookEntry | null, hasPendingWrites: boolean) => void
): Unsubscribe {
  const q = query(
    collection(getDb(), `couples/${coupleId}/cashbookEntries`),
    orderBy('createdAt', 'desc'),
    limit(1)
  );
  return onSnapshot(q, (snap) => {
    const first = snap.docs[0];
    onChange(
      first
        ? ({ ...(first.data() as Omit<CashbookEntry, 'id'>), id: first.id } as CashbookEntry)
        : null,
      snap.metadata.hasPendingWrites
    );
  });
}

/**
 * 내역 1건 조회(없으면 null). 기록 완료 푸시 딥링크(`?entryId=`)처럼 현재 조회 범위 밖의 내역을
 * 직접 열어야 할 때 쓴다 — docs/pages/inner/cashbook-recurring-auto-record.md 「UI 구성 5」.
 */
export async function getEntry(coupleId: string, entryId: string): Promise<CashbookEntry | null> {
  const snap = await getDoc(doc(getDb(), `couples/${coupleId}/cashbookEntries/${entryId}`));
  if (!snap.exists()) return null;
  return { ...(snap.data() as Omit<CashbookEntry, 'id'>), id: snap.id };
}

export async function addEntry(coupleId: string, data: NewCashbookEntry): Promise<string> {
  return _addEntry(getDb(), coupleId, data);
}

export async function addEntries(coupleId: string, entries: NewCashbookEntry[]): Promise<number> {
  return _addEntries(getDb(), coupleId, entries);
}

/**
 * 내역 초안을 검증한 뒤 한 번에 저장한다. 하나라도 형식이 틀리면 아무것도 저장하지 않고 던진다.
 * 사람이 폼으로 확인하지 않은 값(모델이 만든 내역)을 저장할 때 쓴다.
 * @returns 저장한 내역의 id (drafts와 같은 순서) — 되돌리기·수정에 쓴다
 */
export async function addEntryDrafts(
  coupleId: string,
  createdBy: string,
  drafts: EntryDraft[]
): Promise<string[]> {
  const entries = drafts.map((draft) => toNewEntry(entryDraftSchema.parse(draft), createdBy));
  return _addEntriesReturningIds(getDb(), coupleId, entries);
}

/**
 * 새로 넣으려는 내역이 이미 기록된 내역과 겹치는지 판정한다.
 * 후보 날짜 앞뒤 하루까지의 기존 내역을 읽어 `annotateDuplicates`로 짝짓는다.
 * @returns candidates와 같은 순서의 판정(겹치지 않으면 null)
 */
export async function findEntryDuplicates(
  coupleId: string,
  candidates: DuplicateCandidate[]
): Promise<(DuplicateMatch | null)[]> {
  const range = duplicateScopeRange(candidates.map((c) => c.date));
  if (!range) return [];
  const existing = await _getEntriesInRange(getDb(), coupleId, range.start, range.end);
  return annotateDuplicates(candidates, existing);
}

export async function updateEntry(
  coupleId: string,
  entryId: string,
  data: Partial<Pick<CashbookEntry, 'type' | 'amount' | 'category' | 'description' | 'date'>>,
  options?: { clearCategorySource?: boolean }
): Promise<void> {
  return _updateEntry(getDb(), coupleId, entryId, data, options);
}

export async function deleteEntry(coupleId: string, entryId: string): Promise<void> {
  return _deleteEntry(getDb(), coupleId, entryId);
}

/**
 * 내역 1건을 카테고리별 여러 건으로 바꾼다(docs/pages/inner/cashbook-split.md).
 * @returns 새 내역의 id (parts와 같은 순서)
 */
export async function splitEntry(
  coupleId: string,
  original: CashbookEntry,
  parts: EntrySplitPart[]
): Promise<string[]> {
  return _splitEntry(getDb(), coupleId, original, parts);
}

export async function countEntriesByCategory(
  coupleId: string,
  categoryName: string
): Promise<number> {
  return _countEntriesByCategory(getDb(), coupleId, categoryName);
}

export async function bulkUpdateEntriesCategory(
  coupleId: string,
  entryIds: string[],
  newCategoryName: string
): Promise<number> {
  return _bulkUpdateEntriesCategory(getDb(), coupleId, entryIds, newCategoryName);
}
