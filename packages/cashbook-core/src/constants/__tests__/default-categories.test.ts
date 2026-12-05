import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES, getDefaultCategories } from '../default-categories';
import { DEFAULT_CATEGORY_TEXT_EN } from '../default-categories.en';

describe('getDefaultCategories', () => {
  it('ko 는 원본 그대로', () => {
    expect(getDefaultCategories('ko')).toBe(DEFAULT_CATEGORIES);
  });

  it('영어 문구가 모든 기본 카테고리를 같은 subGroup·순서로 덮는다', () => {
    for (const cat of DEFAULT_CATEGORIES) {
      expect(DEFAULT_CATEGORY_TEXT_EN[cat.subGroup]?.[cat.sortOrder]?.name, cat.name).toBeTruthy();
    }
  });

  it('en 은 이름·설명·예시만 바꾸고 아이콘·색·순서는 원본을 따른다', () => {
    const en = getDefaultCategories('en');
    expect(en).toHaveLength(DEFAULT_CATEGORIES.length);
    en.forEach((cat, i) => {
      const ko = DEFAULT_CATEGORIES[i]!;
      expect(cat).toMatchObject({
        group: ko.group,
        subGroup: ko.subGroup,
        icon: ko.icon,
        color: ko.color,
        sortOrder: ko.sortOrder,
      });
      expect(cat.name).not.toBe(ko.name);
      expect(cat.name).toMatch(/^[\x20-\x7E]+$/);
    });
  });

  // 내역은 카테고리를 이름으로 가리킨다. 같은 수입/지출 안에 같은 이름이 둘이면(예: 공통 식비·각자 식비)
  // 어느 쪽에 적은 내역인지 구분할 수 없다.
  it.each(['ko', 'en'] as const)('%s: 같은 group 안에서 이름이 겹치지 않는다', (locale) => {
    const keys = getDefaultCategories(locale).map((c) => `${c.group}|${c.name}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
