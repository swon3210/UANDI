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

function batchKey(c: DuplicateCandidate): string {
  return [c.type, c.amount, c.date, normalizeDescription(c.description)].join('|');
}

/**
 * 겹쳐 찍은 스크린샷끼리의 중복을 찾는다.
 * 같은 첨부 안에서 똑같은 내역이 여러 번 나오는 것은 정상(같은 날 같은 가게 두 번)이므로 건드리지 않고,
 * **다른 첨부**에서 같은 내역(구분·금액·날짜·설명)이 다시 나온 만큼만 중복으로 본다.
 * 예: 1번 캡처에 2건, 2번 캡처에 같은 내역 3건 → 2번의 앞 2건이 중복, 3번째는 새 내역.
 */
function findBatchDuplicates(candidates: DuplicateCandidate[]): Set<number> {
  const duplicates = new Set<number>();
  // key → 지금까지 본 첨부들에서의 최대 등장 횟수
  const keptByKey = new Map<string, number>();
  const sources = [...new Set(candidates.map((c) => c.sourceIndex))]
    .filter((s): s is number => s !== undefined)
    .sort((a, b) => a - b);

  for (const source of sources) {
    const seenInSource = new Map<string, number>();
    candidates.forEach((candidate, index) => {
      if (candidate.sourceIndex !== source) return;
      const key = batchKey(candidate);
      const nth = (seenInSource.get(key) ?? 0) + 1;
      seenInSource.set(key, nth);
      if (nth <= (keptByKey.get(key) ?? 0)) duplicates.add(index);
    });
    for (const [key, count] of seenInSource) {
      keptByKey.set(key, Math.max(keptByKey.get(key) ?? 0, count));
    }
  }
  return duplicates;
}

/**
 * 새 내역들의 중복 여부를 한 번에 판정한다. 결과는 입력과 같은 순서이며, 중복이 아니면 null.
 *
 * 1. 묶음 안 중복(batch) — 다른 첨부에서 같은 내역이 다시 나온 것
 * 2. 기존 내역과 같은 날·같은 구분·같은 금액(existing)
 * 3. 기존 내역과 하루 차이·같은 구분·같은 금액 — 설명까지 비슷하면 existing(승인일·매입일 차이),
 *    아니면 similar
 *
 * 기존 내역 1건은 새 내역 1건하고만 짝짓는다. 그래서 기존에 커피 1건이 있고 새로 2건이 들어오면
 * 1건만 중복이 되고 나머지 1건은 추가된다.
 */
export function annotateDuplicates(
  candidates: DuplicateCandidate[],
  existing: CashbookEntry[]
): (DuplicateMatch | null)[] {
  const result: (DuplicateMatch | null)[] = candidates.map(() => null);

  const batch = findBatchDuplicates(candidates);
  for (const index of batch) {
    result[index] = { kind: 'batch', existingDate: candidates[index].date };
  }

  const pool = existing.map((e) => ({
    id: e.id,
    type: e.type,
    amount: e.amount,
    date: dayjs(e.date.toDate()).format('YYYY-MM-DD'),
    description: e.description ?? '',
    used: false,
  }));
  const sameMoney = (p: (typeof pool)[number], c: DuplicateCandidate) =>
    !p.used && p.type === c.type && p.amount === c.amount;

  // 같은 날짜부터 짝짓는다(하루 차이 후보가 같은 날 후보를 먼저 가져가지 않도록)
  candidates.forEach((candidate, index) => {
    if (result[index]) return;
    const match = pool.find((p) => sameMoney(p, candidate) && p.date === candidate.date);
    if (!match) return;
    match.used = true;
    result[index] = { kind: 'existing', existingId: match.id, existingDate: match.date };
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
    };
  });

  return result;
}
