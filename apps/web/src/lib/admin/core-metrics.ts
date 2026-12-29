import type { CoreMetrics, MetricGroups, MetricRatio } from '@/services/admin-metrics';

/**
 * 핵심 지표 계산의 순수 로직(docs/12-metrics.md). Firebase 를 import 하지 않는다.
 * 날짜는 모두 "서울 날짜 번호"(1970-01-01 = 0 인 정수)로 다룬다.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 활성화를 판단하는 기간: 가계부를 만든 날부터 7일 */
const ACTIVATION_WINDOW_DAYS = 7;
/** 유지: 첫 기록 몇 주 뒤를 볼 것인가 */
const RETENTION_WEEK = 4;
/** 기록 주기 분포를 볼 기간: 오늘까지 최근 4주(28일) */
const RHYTHM_WEEKS = 4;

export const seoulDay = (ms: number) => Math.floor((ms + SEOUL_OFFSET_MS) / DAY_MS);
export const dayKey = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

type EntryMark = { createdAtMs: number | null; createdBy: string; autoRecord: boolean };

/** 가계부(couples 문서) 하나에서 지표 계산에 쓰는 것 */
export type MetricBook = {
  memberUids: string[];
  createdDay: number | null;
  /** 사람이 직접 적은 내역 */
  records: { day: number; uid: string }[];
  /** 정기 자동 기록이 쌓인 날 */
  autoDays: number[];
  /** uid → 마지막으로 앱을 연 날 */
  lastActiveDays: Record<string, number>;
};

const isCouple = (book: MetricBook) => book.memberUids.length === 2;
const isSolo = (book: MetricBook) => book.memberUids.length === 1;

export const byGroup = <T>(
  books: MetricBook[],
  compute: (list: MetricBook[]) => T
): MetricGroups<T> => ({
  all: compute(books),
  couple: compute(books.filter(isCouple)),
  solo: compute(books.filter(isSolo)),
});

/** 내역을 사람이 적은 것과 정기 자동 기록으로 나눈다. 작성 시각이 없는 내역은 뺀다. */
export function splitEntries(entries: EntryMark[]): Pick<MetricBook, 'records' | 'autoDays'> {
  const records: MetricBook['records'] = [];
  const autoDays: number[] = [];
  for (const e of entries) {
    if (e.createdAtMs == null) continue;
    const day = seoulDay(e.createdAtMs);
    if (e.autoRecord) autoDays.push(day);
    else records.push({ day, uid: e.createdBy });
  }
  return { records, autoDays };
}

const recorded = (book: MetricBook, from: number, to: number) =>
  book.records.some((r) => r.day >= from && r.day <= to);

/** 멤버가 from 부터 오늘까지 앱을 열었는가. 내역을 적었다면 앱을 연 것이다 */
const openedSince = (book: MetricBook, uid: string, from: number) =>
  (book.lastActiveDays[uid] ?? -Infinity) >= from ||
  book.records.some((r) => r.uid === uid && r.day >= from);

/**
 * 살아 있는 가계부: 최근 7일(오늘 포함)에 새 내역이 쌓였고 누군가 앱을 연 가계부.
 * 직접 적었으면 그것만으로 충분하고, 자동 기록만 쌓였으면 멤버가 앱을 열었어야 한다.
 * 앱을 연 기록은 마지막 시각만 남아, 끝이 오늘인 기간이라야 정확히 센다.
 */
function isAlive(book: MetricBook, today: number) {
  const from = today - 6;
  if (recorded(book, from, today)) return true;
  return (
    book.autoDays.some((day) => day >= from && day <= today) &&
    book.memberUids.some((uid) => openedSince(book, uid, from))
  );
}

/** 함께 보기: 살아 있는 커플 가계부 중 최근 7일에 둘 다 앱을 연 가계부 */
function coViewing(books: MetricBook[], today: number): MetricRatio {
  const alive = books.filter((b) => isCouple(b) && isAlive(b, today));
  const both = alive.filter((b) => b.memberUids.every((uid) => openedSince(b, uid, today - 6)));
  return { count: both.length, of: alive.length };
}

/** 첫 7일이 다 지난 가계부 중, 그 안에 한 번이라도 직접 적은 가계부 */
function activation(books: MetricBook[], today: number): MetricRatio {
  const starts = books.flatMap((b) =>
    b.createdDay != null && b.createdDay + ACTIVATION_WINDOW_DAYS <= today
      ? [{ b, from: b.createdDay }]
      : []
  );
  const hit = starts.filter(({ b, from }) => recorded(b, from, from + ACTIVATION_WINDOW_DAYS - 1));
  return { count: hit.length, of: starts.length };
}

/** 첫 기록일부터 7일씩 끊어, 4주 뒤의 7일이 다 지난 가계부 중 그 7일에 직접 적은 가계부 */
function retention(books: MetricBook[], today: number): MetricRatio {
  const starts = books
    .filter((b) => b.records.length > 0)
    .map((b) => ({
      b,
      from: b.records.reduce((min, r) => Math.min(min, r.day), Infinity) + RETENTION_WEEK * 7,
    }))
    .filter(({ from }) => from + 7 <= today);
  const kept = starts.filter(({ b, from }) => recorded(b, from, from + 6));
  return { count: kept.length, of: starts.length };
}

/**
 * 최근 4주 중 몇 주에 직접 적었는지 분포(0~4주). 한 달에 한 번 몰아 적는 집이 많으면
 * 핵심 지표의 7일이 짧다는 뜻이다. 첫 기록이 4주보다 오래된 가계부만 본다.
 */
function rhythm(books: MetricBook[], today: number): number[] {
  const start = today - RHYTHM_WEEKS * 7 + 1;
  const counts = Array<number>(RHYTHM_WEEKS + 1).fill(0);
  for (const b of books) {
    if (!b.records.some((r) => r.day < start)) continue;
    let weeks = 0;
    for (let i = 0; i < RHYTHM_WEEKS; i += 1)
      if (recorded(b, start + i * 7, start + i * 7 + 6)) weeks += 1;
    counts[weeks]! += 1;
  }
  return counts;
}

export function computeCoreMetrics({
  userUids,
  books,
  today,
}: {
  userUids: string[];
  books: MetricBook[];
  today: number;
}): CoreMetrics {
  const coupleUids = new Set(books.filter(isCouple).flatMap((b) => b.memberUids));
  return {
    alive: {
      from: dayKey(today - 6),
      to: dayKey(today),
      ...byGroup(books, (list) => list.filter((b) => isAlive(b, today)).length),
    },
    activation: byGroup(books, (list) => activation(list, today)),
    retention: byGroup(books, (list) => retention(list, today)),
    connection: {
      count: userUids.filter((uid) => coupleUids.has(uid)).length,
      of: userUids.length,
    },
    coViewing: coViewing(books, today),
    rhythm: byGroup(books, (list) => rhythm(list, today)),
  };
}
