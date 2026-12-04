import dayjs from 'dayjs';
import type { CashbookEntryType } from '@/types';
import type { EntryEditFilter } from './protocol';

/**
 * 말랑이의 내역 수정·삭제 — 찾을 조건으로 내역을 고르는 순수 함수들
 * (docs/pages/inner/cashbook-assistant.md 「내역 고치기·지우기」).
 *
 * 말랑이(모델)는 내역을 볼 수 없어 조건만 정한다. 브라우저가 그 기간의 내역을 읽어 여기서 고르고,
 * 확인 카드에 보여 준 뒤 사용자가 고른 것만 바꾼다.
 */

/** 기간을 말하지 않았을 때 찾는 범위: 오늘까지 최근 몇 달 */
export const ENTRY_EDIT_DEFAULT_MONTHS = 3;
/** 한 번에 찾는 기간의 상한(달). 넘으면 끝 날짜에서 이만큼만 본다 */
export const ENTRY_EDIT_MAX_RANGE_MONTHS = 12;
/** 확인 카드에 보여 주는 내역 수의 상한 */
export const ENTRY_EDIT_MAX_ROWS = 30;

/** 찾고 고치는 데 쓰는 내역의 모양 (날짜는 YYYY-MM-DD) */
export type EditableEntry = {
  id: string;
  type: CashbookEntryType;
  amount: number;
  category: string;
  description: string;
  date: string;
};

/** 찾을 기간(YYYY-MM-DD, 양 끝 포함) */
export function entryEditRange(
  filter: Pick<EntryEditFilter, 'month' | 'startDate' | 'endDate'>,
  today: string
): { start: string; end: string } {
  if (filter.startDate && filter.endDate) {
    const end = dayjs(filter.endDate);
    const earliest = end.subtract(ENTRY_EDIT_MAX_RANGE_MONTHS, 'month').add(1, 'day');
    const start = dayjs(filter.startDate).isBefore(earliest) ? earliest : dayjs(filter.startDate);
    return { start: start.format('YYYY-MM-DD'), end: filter.endDate };
  }
  if (filter.month) {
    const month = dayjs(`${filter.month}-01`);
    return {
      start: month.startOf('month').format('YYYY-MM-DD'),
      end: month.endOf('month').format('YYYY-MM-DD'),
    };
  }
  const end = dayjs(today);
  return {
    start: end.subtract(ENTRY_EDIT_DEFAULT_MONTHS, 'month').add(1, 'day').format('YYYY-MM-DD'),
    end: end.format('YYYY-MM-DD'),
  };
}

/** 글자를 맞대 보는 키: 공백을 지우고 소문자로 */
const textKey = (text: string) => text.replace(/\s+/g, '').toLowerCase();

/**
 * 조건에 맞는 내역을 고른다(기간은 읽을 때 이미 걸렀다고 보고 다시 보지 않는다).
 * - 내용 글자(keyword)는 공백·대소문자를 무시하고 내역 내용에 들어 있는지 본다.
 * - 카테고리도 공백·대소문자를 무시하고 같은지 본다.
 * 최근 날짜가 위로 오게 정렬한다.
 */
export function matchEntriesForEdit<T extends EditableEntry>(
  entries: T[],
  filter: Pick<EntryEditFilter, 'type' | 'category' | 'keyword' | 'amount'>
): T[] {
  const keyword = filter.keyword ? textKey(filter.keyword) : null;
  const category = filter.category ? textKey(filter.category) : null;
  return entries
    .filter((entry) => {
      if (filter.type && entry.type !== filter.type) return false;
      if (filter.amount !== null && entry.amount !== filter.amount) return false;
      if (category && textKey(entry.category) !== category) return false;
      if (keyword && !textKey(entry.description).includes(keyword)) return false;
      return true;
    })
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}

/** 내역 수정으로 바꿀 값(이미 카테고리 이름을 목록에서 찾은 뒤). 바꾸지 않는 값은 없다 */
export type ResolvedEntryChanges = Partial<
  Pick<EditableEntry, 'type' | 'amount' | 'category' | 'description' | 'date'>
>;

/** 이 내역에서 실제로 바뀌는 값만 남긴다. 바뀌는 것이 없으면 빈 객체 */
export function changesForEntry(
  entry: EditableEntry,
  changes: ResolvedEntryChanges
): ResolvedEntryChanges {
  const result: ResolvedEntryChanges = {};
  if (changes.type !== undefined && changes.type !== entry.type) result.type = changes.type;
  if (changes.amount !== undefined && changes.amount !== entry.amount) {
    result.amount = changes.amount;
  }
  if (changes.category !== undefined && changes.category !== entry.category) {
    result.category = changes.category;
  }
  if (changes.description !== undefined && changes.description !== entry.description) {
    result.description = changes.description;
  }
  if (changes.date !== undefined && changes.date !== entry.date) result.date = changes.date;
  return result;
}
