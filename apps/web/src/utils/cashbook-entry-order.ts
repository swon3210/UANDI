type TimeLike = { toMillis: () => number };

type OrderableEntry = {
  date: TimeLike;
  /** 저장 직후 서버 시각이 채워지기 전에는 비어 있을 수 있다 */
  createdAt?: TimeLike | null;
};

/**
 * 내역을 오래된 것 → 최근 순으로 비교한다 (최신순은 부호를 뒤집어 쓴다).
 * 날짜 시각이 같으면(빠른 추가·가져오기는 그날 자정으로 저장한다) 기록한 순서로 가른다 —
 * 안 그러면 방금 추가한 내역이 같은 날짜 안에서 아무 자리에나 끼어든다.
 */
export function compareEntriesByTime(a: OrderableEntry, b: OrderableEntry): number {
  const byDate = a.date.toMillis() - b.date.toMillis();
  if (byDate !== 0) return byDate;
  const created = (e: OrderableEntry) => e.createdAt?.toMillis() ?? Number.POSITIVE_INFINITY;
  const ca = created(a);
  const cb = created(b);
  return ca === cb ? 0 : ca - cb;
}
