import dayjs from 'dayjs';
import type { CashbookEntry, CashbookEntryType } from '@/types';

/** 중복 검사 대상(AI가 파싱한 새 내역 1건). */
export type DuplicateCandidate = {
  type: CashbookEntryType;
  amount: number;
  date: string; // YYYY-MM-DD
  description: string;
  /** 이 내역이 나온 첨부의 순번. 텍스트에서 나온 내역은 없다. */
  sourceIndex?: number;
  /** 카테고리. 판정에는 쓰지 않고, 짝지어진 내역을 보여 줄 때만 쓴다. */
  category?: string;
};

/**
 * 중복 판정 종류.
 * - existing: 이미 기록된 내역과 같은 거래로 본다 → 기본으로 추가에서 제외
 * - batch:    같은 묶음 안에서 겹쳐 찍힌 내역 → 기본으로 추가에서 제외
 * - similar:  하루 차이로 같은 금액의 내역이 있지만 같은 거래인지 확실하지 않다 → 추가 대상에 두고 표시만
 */
export type DuplicateKind = 'existing' | 'batch' | 'similar';

export type DuplicateMatch = {
  kind: DuplicateKind;
  /** 짝지어진 기존 내역 id. batch는 없다. */
  existingId?: string;
  /** 짝지어진 내역의 날짜(YYYY-MM-DD). batch는 자기 날짜. */
  existingDate: string;
  /**
   * 짝지어진 내역의 설명(없으면 빈 문자열). 화면이 "어떤 내역과 겹치는지"를 보여 주는 데 쓴다.
   * 이 필드가 생기기 전에 만든 값에는 없을 수 있다.
   */
  matchedDescription?: string;
  /** batch만: 짝지어진 내역이 나온 첨부의 순번(0부터). */
  matchedSourceIndex?: number;
  /** 짝지어진 내역의 카테고리(알 때만). 비교 시트에 보여 준다. */
  matchedCategory?: string;
};

/**
 * 중복 검사에 필요한 기존 내역의 조회 범위: (가장 이른 날짜 − 1일) ~ (가장 늦은 날짜 + 1일).
 * 하루 차이(승인일·매입일)까지 보기 때문에 앞뒤로 하루씩 넓힌다. 날짜가 없으면 null.
 */
export function duplicateScopeRange(dates: string[]): { start: Date; end: Date } | null {
  if (dates.length === 0) return null;
  const parsed = dates.map((d) => dayjs(d));
  const min = parsed.reduce((a, b) => (a.isBefore(b) ? a : b)).subtract(1, 'day');
  const max = parsed.reduce((a, b) => (a.isAfter(b) ? a : b)).add(1, 'day');
  return { start: min.startOf('day').toDate(), end: max.endOf('day').toDate() };
}

/** 기본으로 추가에서 제외하는 판정인지. similar는 사용자가 확인만 하면 되므로 제외하지 않는다. */
export function isExcludedByDefault(match: DuplicateMatch | null | undefined): boolean {
  return match?.kind === 'existing' || match?.kind === 'batch';
}

/**
 * 읽은 내역을 기본으로 추가 대상에 넣을지. 중복(기존 내역·겹쳐 찍힘)과 카드대금 출금은 뺀다.
 * 카드대금은 카드로 쓴 내역과 겹칠 수 있어 빼 두고, 카드 내역을 따로 적지 않는 사람이 스위치로 넣는다.
 */
export function isSelectedByDefault(
  entry: { isCardPayment?: boolean },
  match: DuplicateMatch | null | undefined
): boolean {
  return !isExcludedByDefault(match) && !entry.isCardPayment;
}

/** 설명 비교용 정규화: 소문자, 공백·문장부호 제거. */
function normalizeDescription(description: string): string {
  return description.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}

/** 두 설명이 같은 거래를 가리킨다고 볼 만큼 비슷한지(같거나 한쪽이 다른 쪽을 포함). */
export function isSimilarDescription(a: string, b: string): boolean {
  const na = normalizeDescription(a);
  const nb = normalizeDescription(b);
  if (na.length < 2 || nb.length < 2) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

/** 묶음 안 중복 비교의 1차 키: 구분·금액·날짜. 설명은 따로 비교한다(같거나 비슷하면 같은 거래). */
function batchMoneyKey(c: DuplicateCandidate): string {
  return [c.type, c.amount, c.date].join('|');
}

/**
 * 묶음 안에서 다른 첨부(스크린샷·PDF 쪽)에 다시 나온 내역을 찾는다 — 겹쳐 찍은 스크린샷,
 * 그리고 한 문서가 같은 거래를 두 번 적는 경우(카드 명세서의 이용내역 표와 해외매출 상세내역 표).
 *
 * 같은 첨부 안에서 똑같은 내역이 여러 번 나오는 것은 정상(같은 날 같은 가게 두 번)이므로 건드리지 않고,
 * **다른 첨부**에서 같은 내역(구분·금액·날짜가 같고 설명이 같거나 비슷함)이 다시 나온 만큼만 중복으로 본다.
 * 예: 1번 캡처에 2건, 2번 캡처에 같은 내역 3건 → 2번의 앞 2건이 중복, 3번째는 새 내역.
 *
 * 설명은 똑같은 것끼리 먼저 짝짓고, 남은 것만 비슷한 설명(`isSimilarDescription`)과 짝짓는다.
 * 모델이 같은 거래를 쪽마다 조금 다르게 적어도("CFA INSTITUTE" / "CFA INSTITUTE 수업료") 잡기 위해서다.
 */
function findBatchDuplicates(candidates: DuplicateCandidate[]): Map<number, number> {
  // 중복인 내역의 순번 → 짝지어진(앞 첨부의) 내역의 순번
  const duplicates = new Map<number, number>();
  // 앞 첨부들에서 남긴(중복이 아닌) 내역. 한 첨부 안에서는 1건이 1건하고만 짝짓는다.
  const kept: {
    index: number;
    moneyKey: string;
    description: string;
    normalized: string;
    usedBy: number;
  }[] = [];
  const sources = [...new Set(candidates.map((c) => c.sourceIndex))]
    .filter((s): s is number => s !== undefined)
    .sort((a, b) => a - b);

  for (const source of sources) {
    const inSource = candidates
      .map((candidate, index) => ({ candidate, index }))
      .filter(({ candidate }) => candidate.sourceIndex === source)
      .map(({ candidate, index }) => ({
        index,
        moneyKey: batchMoneyKey(candidate),
        description: candidate.description,
        normalized: normalizeDescription(candidate.description),
      }));

    const matched = new Set<number>();
    const pair = (
      sameDescription: (k: (typeof kept)[number], c: (typeof inSource)[number]) => boolean
    ) => {
      for (const c of inSource) {
        if (matched.has(c.index)) continue;
        const match = kept.find(
          (k) => k.usedBy !== source && k.moneyKey === c.moneyKey && sameDescription(k, c)
        );
        if (!match) continue;
        match.usedBy = source;
        matched.add(c.index);
        duplicates.set(c.index, match.index);
      }
    };
    pair((k, c) => k.normalized === c.normalized);
    pair((k, c) => isSimilarDescription(k.description, c.description));

    for (const c of inSource) {
      if (matched.has(c.index)) continue;
      kept.push({
        index: c.index,
        moneyKey: c.moneyKey,
        description: c.description,
        normalized: c.normalized,
        usedBy: source,
      });
    }
  }
  return duplicates;
}

type PoolEntry = {
  id: string;
  type: CashbookEntryType;
  amount: number;
  category: string;
  date: string;
  description: string;
  used: boolean;
};

/**
 * 기존 내역을 비교용 목록으로 바꾼다. 내역 나누기로 생긴 내역(splitGroup)은 **묶음마다 한 건**으로 합치고
 * 금액은 나누기 전 원래 금액(total)을 쓴다 — 카드 내역에는 나누기 전 결제 한 줄만 있기 때문이다
 * (docs/pages/inner/cashbook-split.md). 날짜·설명은 묶음의 첫 내역, 카테고리는 묶음의 카테고리를 이어 붙인다.
 */
function toDuplicatePool(existing: CashbookEntry[]): PoolEntry[] {
  const pool: PoolEntry[] = [];
  const groups = new Map<string, PoolEntry>();
  for (const e of existing) {
    const group = e.splitGroup ? groups.get(e.splitGroup.id) : undefined;
    if (group) {
      if (e.category && !group.category.split(', ').includes(e.category)) {
        group.category = group.category ? `${group.category}, ${e.category}` : e.category;
      }
      continue;
    }
    const item: PoolEntry = {
      id: e.id,
      type: e.type,
      amount: e.splitGroup ? e.splitGroup.total : e.amount,
      category: e.category ?? '',
      date: dayjs(e.date.toDate()).format('YYYY-MM-DD'),
      description: e.description ?? '',
      used: false,
    };
    if (e.splitGroup) groups.set(e.splitGroup.id, item);
    pool.push(item);
  }
  return pool;
}

/**
 * 새 내역들의 중복 여부를 한 번에 판정한다. 결과는 입력과 같은 순서이며, 중복이 아니면 null.
 *
 * 1. 묶음 안 중복(batch) — 다른 첨부에서 같은 내역(설명이 같거나 비슷함)이 다시 나온 것
 * 2. 기존 내역과 같은 날·같은 구분·같은 금액(existing)
 * 3. 기존 내역과 하루 차이·같은 구분·같은 금액 — 설명까지 비슷하면 existing(승인일·매입일 차이),
 *    아니면 similar
 *
 * 기존 내역 1건은 새 내역 1건하고만 짝짓는다. 그래서 기존에 커피 1건이 있고 새로 2건이 들어오면
 * 1건만 중복이 되고 나머지 1건은 추가된다.
 *
 * 내역 나누기로 생긴 기존 내역은 묶음을 원래 금액의 한 건으로 보고 짝짓는다(`toDuplicatePool`).
 */
export function annotateDuplicates(
  candidates: DuplicateCandidate[],
  existing: CashbookEntry[]
): (DuplicateMatch | null)[] {
  const result: (DuplicateMatch | null)[] = candidates.map(() => null);

  const batch = findBatchDuplicates(candidates);
  for (const [index, matchedIndex] of batch) {
    const matched = candidates[matchedIndex];
    result[index] = {
      kind: 'batch',
      existingDate: candidates[index].date,
      matchedDescription: matched.description,
      ...(matched.sourceIndex === undefined ? {} : { matchedSourceIndex: matched.sourceIndex }),
      ...(matched.category ? { matchedCategory: matched.category } : {}),
    };
  }

  const pool = toDuplicatePool(existing);
  const sameMoney = (p: PoolEntry, c: DuplicateCandidate) =>
    !p.used && p.type === c.type && p.amount === c.amount;

  // 같은 날짜부터 짝짓는다(하루 차이 후보가 같은 날 후보를 먼저 가져가지 않도록)
  candidates.forEach((candidate, index) => {
    if (result[index]) return;
    const match = pool.find((p) => sameMoney(p, candidate) && p.date === candidate.date);
    if (!match) return;
    match.used = true;
    result[index] = {
      kind: 'existing',
      existingId: match.id,
      existingDate: match.date,
      matchedDescription: match.description,
      ...(match.category ? { matchedCategory: match.category } : {}),
    };
  });

  candidates.forEach((candidate, index) => {
    if (result[index]) return;
    const day = dayjs(candidate.date);
    const adjacent = pool.filter(
      (p) => sameMoney(p, candidate) && Math.abs(dayjs(p.date).diff(day, 'day')) === 1
    );
    if (adjacent.length === 0) return;
    const similar = adjacent.find((p) =>
      isSimilarDescription(p.description, candidate.description)
    );
    const match = similar ?? adjacent[0];
    match.used = true;
    result[index] = {
      kind: similar ? 'existing' : 'similar',
      existingId: match.id,
      existingDate: match.date,
      matchedDescription: match.description,
      ...(match.category ? { matchedCategory: match.category } : {}),
    };
  });

  return result;
}
