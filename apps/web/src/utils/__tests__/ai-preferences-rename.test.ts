import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_AI_PREFERENCES } from '@uandi/ui';
import {
  categoryRenameToFollow,
  renameCategoryInAiPreferences,
} from '@/utils/ai-preferences-rename';

const CATEGORIES = [
  { id: 'a', name: '식비' },
  { id: 'b', name: '식비' },
  { id: 'c', name: '교통' },
];

describe('categoryRenameToFollow', () => {
  it('이름이 바뀌면 옛 이름과 새 이름을 돌려준다', () => {
    assert.deepEqual(categoryRenameToFollow(CATEGORIES, 'c', ' 대중교통 '), {
      from: '교통',
      to: '대중교통',
    });
  });

  it('이름이 그대로거나 바꾸지 않으면 null', () => {
    assert.equal(categoryRenameToFollow(CATEGORIES, 'c', '교통'), null);
    assert.equal(categoryRenameToFollow(CATEGORIES, 'c', undefined), null);
    assert.equal(categoryRenameToFollow(CATEGORIES, 'zz', '새 이름'), null);
  });

  it('같은 이름의 카테고리가 하나 더 있으면 옛 이름이 살아 있으므로 null', () => {
    assert.equal(categoryRenameToFollow(CATEGORIES, 'a', '외식'), null);
  });
});

describe('renameCategoryInAiPreferences', () => {
  const prefs = {
    ...DEFAULT_AI_PREFERENCES,
    parseEntries: {
      enabled: false,
      categoryRules: [
        { match: '지하철', category: '교통' },
        { match: '스타벅스', category: '카페' },
      ],
      transferKeywords: [],
    },
    cashflowPrediction: {
      ...DEFAULT_AI_PREFERENCES.cashflowPrediction,
      excludedCategories: ['교통', '여행'],
    },
  };

  it('분류 규칙과 예측 제외 목록의 이름을 함께 바꾸고 원본은 그대로 둔다', () => {
    const next = renameCategoryInAiPreferences(prefs, '교통', '대중교통');
    assert.deepEqual(next?.parseEntries.categoryRules, [
      { match: '지하철', category: '대중교통' },
      { match: '스타벅스', category: '카페' },
    ]);
    assert.deepEqual(next?.cashflowPrediction.excludedCategories, ['대중교통', '여행']);
    assert.equal(prefs.parseEntries.categoryRules[0].category, '교통');
  });

  it('그 이름을 쓰는 곳이 없으면 null', () => {
    assert.equal(renameCategoryInAiPreferences(prefs, '식비', '밥값'), null);
  });
});
