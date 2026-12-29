import { describe, expect, it } from 'vitest';
import { isSavingEntry, savingCategoryNames, sumEntryFlows } from '../saving';

const names = savingCategoryNames([
  { group: 'expense', subGroup: 'saving', name: '투자' },
  { group: 'expense', subGroup: 'variable_common', name: '식비' },
  { group: 'income', subGroup: 'irregular_income', name: '투자' },
]);

describe('저축·투자 판정', () => {
  it('구분이 saving 인 지출 카테고리 이름만 모은다', () => {
    expect([...names]).toEqual(['투자']);
    expect(savingCategoryNames(undefined).size).toBe(0);
  });

  it('이름이 같아도 수입 내역은 저축·투자가 아니다', () => {
    expect(isSavingEntry({ type: 'expense', category: '투자' }, names)).toBe(true);
    expect(isSavingEntry({ type: 'income', category: '투자' }, names)).toBe(false);
  });

  it('합계를 셋으로 나누고, 찾을 수 없는 카테고리는 지출로 센다', () => {
    expect(
      sumEntryFlows(
        [
          { type: 'income', category: '투자', amount: 7 },
          { type: 'expense', category: '투자', amount: 100 },
          { type: 'expense', category: '식비', amount: 20 },
          { type: 'expense', category: '지운 카테고리', amount: 3 },
        ],
        names
      )
    ).toEqual({ income: 7, expense: 23, saving: 100 });
  });
});
