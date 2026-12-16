import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CashbookEntry } from '@/types';
import { MAX_CATEGORY_HINTS, buildCategoryHints } from '@/utils/category-hints';

const entry = (description: string, category: string, categorySource?: 'ai' | 'hint') =>
  ({ description, category, categorySource }) as unknown as CashbookEntry;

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

  it('AI가 스스로 고르고 사용자가 바꾸지 않은 내역은 힌트가 되지 않는다', () => {
    assert.deepEqual(
      buildCategoryHints([entry('스타벅스', '외식', 'ai'), entry('스타벅스', '외식', 'ai')]),
      []
    );
  });

  it('사용자가 한 번 고친 카테고리가 고치지 않은 AI 분류 여러 건을 이긴다', () => {
    const hints = buildCategoryHints([
      entry('스타벅스', '외식', 'ai'),
      entry('스타벅스', '외식', 'ai'),
      entry('스타벅스', '카페'),
      entry('스타벅스', '외식', 'ai'),
    ]);
    assert.deepEqual(hints, [{ description: '스타벅스', category: '카페' }]);
  });

  it('힌트를 따라간 내역은 사용자가 정한 내역이 없을 때만 힌트가 된다', () => {
    assert.deepEqual(
      buildCategoryHints([entry('스타벅스', '카페', 'hint'), entry('스타벅스', '카페', 'hint')]),
      [{ description: '스타벅스', category: '카페' }]
    );
    // 사용자가 새로 정한 1건이 예전 결정을 따라간 여러 건보다 우선한다
    const hints = buildCategoryHints([
      entry('스타벅스', '간식'),
      entry('스타벅스', '카페', 'hint'),
      entry('스타벅스', '카페', 'hint'),
    ]);
    assert.deepEqual(hints, [{ description: '스타벅스', category: '간식' }]);
  });

  it('AI 분류만 있는 설명은 등장 횟수에도 세지 않는다', () => {
    const many = Array.from({ length: MAX_CATEGORY_HINTS }, (_, i) => entry(`가게${i}`, '식비'));
    const noisy = Array.from({ length: 5 }, () => entry('편의점', '식비', 'ai'));
    const hints = buildCategoryHints([...noisy, ...many]);
    assert.equal(hints.length, MAX_CATEGORY_HINTS);
    assert.ok(!hints.some((h) => h.description === '편의점'));
  });

  it('내역 나누기로 생긴 내역은 세지 않는다', () => {
    const part = (description: string, category: string) =>
      ({
        description,
        category,
        splitGroup: { id: 'g1', total: 140000 },
      }) as unknown as CashbookEntry;
    const hints = buildCategoryHints([
      part('코스트코', '소모품'),
      part('코스트코', '소모품'),
      part('코스트코', '식비'),
      entry('코스트코', '식비'),
    ]);
    assert.deepEqual(hints, [{ description: '코스트코', category: '식비' }]);
    assert.deepEqual(buildCategoryHints([part('코스트코', '소모품')]), []);
  });
});
