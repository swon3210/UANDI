import type { CashbookEntry } from '@/types';

/** AI 파싱에 전달하는 "과거 내역 설명 → 카테고리" 힌트 1건. */
export type CategoryHint = {
  description: string;
  category: string;
};

/** 한 요청에 보내는 힌트 상한. 프롬프트 길이·비용을 묶기 위한 값. */
export const MAX_CATEGORY_HINTS = 100;
/** 힌트 설명 최대 길이. 긴 메모는 앞부분만 쓴다. */
export const MAX_HINT_DESCRIPTION_LEN = 40;

/** 설명을 비교용 키로 정규화한다(공백 축약·소문자). */
function normalizeDescription(description: string): string {
  return description.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, MAX_HINT_DESCRIPTION_LEN);
}

/** 가장 많이 쓰인 카테고리. Map은 삽입 순서를 유지하므로(최근 내역이 먼저) 동률이면 최근 것이 남는다. */
function mostFrequent(votes: Map<string, number>): string {
  let best = '';
  let bestCount = -1;
  for (const [category, count] of votes) {
    if (count > bestCount) {
      best = category;
      bestCount = count;
    }
  }
  return best;
}

/**
 * 과거 내역에서 "설명 → 카테고리" 힌트를 만든다.
 *
 * 힌트는 **사용자가 정한 카테고리**만 배운다. AI가 고른 카테고리를 그대로 되돌려 주면 한 번 틀린 분류가
 * 스스로 굳기 때문이다(entry.categorySource, docs/pages/05-ai-features.md).
 * - `categorySource === 'ai'`(AI가 스스로 고르고 사용자가 바꾸지 않음)인 내역은 세지 않는다.
 * - 설명마다 사용자가 정한 내역(categorySource 없음)이 있으면 그것만으로 정한다.
 *   없을 때만 `'hint'`(예전 사용자 결정을 따라간 내역)로 정한다.
 * - 같은 설명이 여러 번 나오면 **가장 자주 쓰인 카테고리** 하나만 남긴다
 *   (동률이면 최근 것 우선 — entries는 date desc 정렬을 가정).
 * - 내역 나누기로 생긴 내역(splitGroup)은 세지 않는다. "코스트코 → 소모품" 같은 낱개가
 *   "코스트코 → 식비" 힌트를 흔들지 않게 한다(docs/pages/inner/cashbook-split.md).
 * - 설명이 비어 있는 내역은 제외한다.
 * - 자주 등장한 설명부터 MAX_CATEGORY_HINTS개까지 자른다.
 */
export function buildCategoryHints(entries: CashbookEntry[]): CategoryHint[] {
  type Bucket = {
    description: string;
    /** 사용자가 정한 내역의 카테고리별 횟수 */
    decided: Map<string, number>;
    /** 예전 사용자 결정(힌트)을 따라간 내역의 카테고리별 횟수 */
    inherited: Map<string, number>;
    total: number;
    firstSeen: number;
  };
  const buckets = new Map<string, Bucket>();

  entries.forEach((entry, index) => {
    if (entry.categorySource === 'ai' || entry.splitGroup) return;
    const key = normalizeDescription(entry.description ?? '');
    if (!key || !entry.category) return;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        description: entry.description.trim().slice(0, MAX_HINT_DESCRIPTION_LEN),
        decided: new Map(),
        inherited: new Map(),
        total: 0,
        firstSeen: index,
      };
      buckets.set(key, bucket);
    }
    bucket.total += 1;
    const votes = entry.categorySource === 'hint' ? bucket.inherited : bucket.decided;
    votes.set(entry.category, (votes.get(entry.category) ?? 0) + 1);
  });

  return [...buckets.values()]
    .sort((a, b) => b.total - a.total || a.firstSeen - b.firstSeen)
    .slice(0, MAX_CATEGORY_HINTS)
    .map((bucket) => ({
      description: bucket.description,
      category: mostFrequent(bucket.decided.size > 0 ? bucket.decided : bucket.inherited),
    }));
}
