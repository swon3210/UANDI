import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CashbookEntry } from '@/types';
import { MAX_CATEGORY_HINTS, buildCategoryHints } from '@/utils/category-hints';

const entry = (description: string, category: string) =>
  ({ description, category }) as unknown as CashbookEntry;

describe('buildCategoryHints', () => {
  it('같은 설명은 가장 자주 쓰인 카테고리 하나로 모은다', () => {
    const hints = buildCategoryHints([
      entry('스타벅스', '데이트'),
      entry('스타벅스', '식비'),
      entry('스타벅스', '식비'),
    ]);
    assert.deepEqual(hints, [{ description: '스타벅스', category: '식비' }]);
  });

  it('동률이면 최근(앞쪽) 카테고리를 쓴다', () => {
    const hints = buildCategoryHints([entry('스타벅스', '데이트'), entry('스타벅스', '식비')]);
    assert.equal(hints[0].category, '데이트');
  });

  it('공백·대소문자만 다른 설명은 같은 것으로 본다', () => {
    const hints = buildCategoryHints([entry('GS25  강남', '식비'), entry('gs25 강남', '식비')]);
    assert.equal(hints.length, 1);
  });

  it('설명이나 카테고리가 비어 있으면 뺀다', () => {
    assert.deepEqual(
      buildCategoryHints([entry('', '식비'), entry('  ', '식비'), entry('택시', '')]),
      []
    );
  });

  it('자주 나온 설명부터 상한까지만 남긴다', () => {
    const many = Array.from({ length: MAX_CATEGORY_HINTS + 20 }, (_, i) =>
      entry(`가게${i}`, '식비')
    );
    const hints = buildCategoryHints([...many, entry('단골', '식비'), entry('단골', '식비')]);
    assert.equal(hints.length, MAX_CATEGORY_HINTS);
    assert.equal(hints[0].description, '단골');
  });
});
