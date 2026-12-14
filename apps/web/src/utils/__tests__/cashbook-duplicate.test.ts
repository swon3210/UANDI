import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CashbookEntry } from '@/types';
import {
  annotateDuplicates,
  isExcludedByDefault,
  isSelectedByDefault,
  isSimilarDescription,
  type DuplicateCandidate,
} from '@/utils/cashbook-duplicate';

/** 중복 검사가 읽는 필드만 채운 기존 내역. */
function existing(
  id: string,
  date: string,
  amount: number,
  description = '',
  type: 'income' | 'expense' = 'expense'
): CashbookEntry {
  return {
    id,
    type,
    amount,
    description,
    date: { toDate: () => new Date(`${date}T12:00:00`) },
  } as unknown as CashbookEntry;
}

function candidate(
  date: string,
  amount: number,
  description = '',
  extra: Partial<DuplicateCandidate> = {}
): DuplicateCandidate {
  return { type: 'expense', amount, date, description, ...extra };
}

const kinds = (result: ReturnType<typeof annotateDuplicates>) => result.map((r) => r?.kind ?? null);

describe('isSimilarDescription', () => {
  it('공백·대소문자·문장부호를 무시하고, 한쪽이 다른 쪽을 포함해도 비슷하다고 본다', () => {
    assert.equal(isSimilarDescription('스타벅스 강남점', '스타벅스강남점'), true);
    assert.equal(isSimilarDescription('STARBUCKS', 'starbucks 강남'), true);
    assert.equal(isSimilarDescription('(주)김밥천국', '김밥천국'), true);
  });

  it('다른 설명이거나 너무 짧으면 비슷하지 않다', () => {
    assert.equal(isSimilarDescription('회식', '김치찌개'), false);
    assert.equal(isSimilarDescription('', '김치찌개'), false);
    assert.equal(isSimilarDescription('김', '김치찌개'), false);
  });
});

describe('annotateDuplicates — 기존 내역과의 중복', () => {
  it('같은 날·같은 구분·같은 금액이면 설명이 달라도 중복(existing)이다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-02', 9000, '김밥천국 강남점')],
      [existing('e1', '2026-12-02', 9000, '점심')]
    );
    assert.deepEqual(result, [
      {
        kind: 'existing',
        existingId: 'e1',
        existingDate: '2026-12-02',
        matchedDescription: '점심',
      },
    ]);
    assert.equal(isExcludedByDefault(result[0]), true);
  });

  it('금액이 같아도 수입/지출 구분이 다르면 중복이 아니다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-02', 9000, '환불', { type: 'income' })],
      [existing('e1', '2026-12-02', 9000, '김치찌개', 'expense')]
    );
    assert.deepEqual(kinds(result), [null]);
  });

  it('기존 내역 1건은 새 내역 1건하고만 짝짓는다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-02', 4500, '커피'), candidate('2026-12-02', 4500, '커피')],
      [existing('e1', '2026-12-02', 4500, '커피')]
    );
    assert.deepEqual(kinds(result), ['existing', null]);
  });

  it('하루 차이·같은 금액에 설명이 비슷하면 중복(existing)으로 본다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-02', 9000, '김치찌개')],
      [existing('e1', '2026-12-01', 9000, '김치찌개')]
    );
    assert.deepEqual(result, [
      {
        kind: 'existing',
        existingId: 'e1',
        existingDate: '2026-12-01',
        matchedDescription: '김치찌개',
      },
    ]);
  });

  it('하루 차이·같은 금액이지만 설명이 다르면 similar — 기본 제외하지 않는다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-02', 9000, '김치찌개')],
      [existing('e1', '2026-12-01', 9000, '회식')]
    );
    assert.deepEqual(kinds(result), ['similar']);
    assert.equal(isExcludedByDefault(result[0]), false);
  });

  it('이틀 이상 차이 나면 중복이 아니다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-03', 9000, '김치찌개')],
      [existing('e1', '2026-12-01', 9000, '김치찌개')]
    );
    assert.deepEqual(kinds(result), [null]);
  });

  it('같은 날 짝이 먼저다 — 매일 같은 금액(교통비)이어도 날짜별로 하나씩 짝짓고 남는 것은 새 내역이다', () => {
    const result = annotateDuplicates(
      [
        candidate('2026-12-01', 1500, '버스'),
        candidate('2026-12-02', 1500, '버스'),
        candidate('2026-12-03', 1500, '버스'),
      ],
      [existing('mon', '2026-12-01', 1500, '버스'), existing('tue', '2026-12-02', 1500, '버스')]
    );
    assert.deepEqual(
      result.map((r) => r?.existingId ?? null),
      ['mon', 'tue', null]
    );
  });
});

describe('annotateDuplicates — 짝지어진 내역 정보', () => {
  it('하루 차이로 짝지어진 기존 내역(existing·similar)도 그 설명을 싣는다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-02', 15000, '카카오T 택시'), candidate('2026-12-05', 8000, '편의점')],
      [existing('e1', '2026-12-01', 15000, '택시'), existing('e2', '2026-12-04', 8000, '점심')]
    );
    assert.deepEqual(result, [
      {
        kind: 'existing',
        existingId: 'e1',
        existingDate: '2026-12-01',
        matchedDescription: '택시',
      },
      { kind: 'similar', existingId: 'e2', existingDate: '2026-12-04', matchedDescription: '점심' },
    ]);
  });

  it('짝지어진 내역의 카테고리를 알면 함께 싣는다(비교 시트용)', () => {
    const withCategory = {
      ...existing('e1', '2026-12-02', 9000, '점심'),
      category: '식비',
    } as CashbookEntry;
    const result = annotateDuplicates(
      [
        candidate('2026-12-02', 9000, '김밥천국'),
        candidate('2026-12-03', 15000, '택시', { sourceIndex: 0, category: '교통' }),
        candidate('2026-12-03', 15000, '택시', { sourceIndex: 1, category: '교통' }),
      ],
      [withCategory]
    );
    assert.equal(result[0]?.matchedCategory, '식비');
    assert.equal(result[2]?.matchedCategory, '교통');
  });

  it('기존 내역에 설명이 없으면 빈 문자열을 싣는다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-02', 9000, '김밥')],
      [existing('e1', '2026-12-02', 9000)]
    );
    assert.equal(result[0]?.matchedDescription, '');
  });
});

describe('annotateDuplicates — 겹쳐 찍은 스크린샷(batch)', () => {
  it('다른 첨부에서 같은 내역이 다시 나오면 뒤의 것이 중복이다', () => {
    const result = annotateDuplicates(
      [
        candidate('2026-12-02', 15000, '택시', { sourceIndex: 0 }),
        candidate('2026-12-02', 15000, '택시', { sourceIndex: 1 }),
      ],
      []
    );
    assert.deepEqual(kinds(result), [null, 'batch']);
    assert.equal(isExcludedByDefault(result[1]), true);
  });

  it('같은 첨부 안에서 똑같은 내역이 두 번 나오는 것은 중복이 아니다', () => {
    const result = annotateDuplicates(
      [
        candidate('2026-12-02', 4500, '커피', { sourceIndex: 0 }),
        candidate('2026-12-02', 4500, '커피', { sourceIndex: 0 }),
      ],
      []
    );
    assert.deepEqual(kinds(result), [null, null]);
  });

  it('앞 첨부에 나온 횟수만큼만 중복으로 본다', () => {
    const result = annotateDuplicates(
      [
        candidate('2026-12-02', 4500, '커피', { sourceIndex: 0 }),
        candidate('2026-12-02', 4500, '커피', { sourceIndex: 1 }),
        candidate('2026-12-02', 4500, '커피', { sourceIndex: 1 }),
      ],
      []
    );
    assert.deepEqual(kinds(result), [null, 'batch', null]);
  });

  it('다른 첨부에서 같은 날·같은 금액에 설명이 비슷하면(한쪽이 다른 쪽을 포함) 중복이다', () => {
    // 카드 명세서: 2쪽 이용내역의 거래가 3쪽 해외매출 상세내역에 다시 적혀 있다
    const result = annotateDuplicates(
      [
        candidate('2026-10-12', 1569993, 'CFA INSTITUTE', { sourceIndex: 1 }),
        candidate('2026-10-12', 1569993, 'CFA INSTITUTE 수업료', { sourceIndex: 2 }),
      ],
      []
    );
    assert.deepEqual(kinds(result), [null, 'batch']);
    // 어느 첨부의 어떤 내역과 겹쳤는지 함께 알려 준다
    assert.deepEqual(result[1], {
      kind: 'batch',
      existingDate: '2026-10-12',
      matchedDescription: 'CFA INSTITUTE',
      matchedSourceIndex: 1,
    });
  });

  it('다른 첨부에서 같은 날·같은 금액이어도 설명이 다르면 중복이 아니다', () => {
    const result = annotateDuplicates(
      [
        candidate('2026-10-12', 12900, '쿠팡', { sourceIndex: 0 }),
        candidate('2026-10-12', 12900, '삼정약국', { sourceIndex: 1 }),
      ],
      []
    );
    assert.deepEqual(kinds(result), [null, null]);
  });

  it('설명이 똑같은 짝을 먼저 짓고, 비슷한 설명은 남은 것끼리 짝짓는다', () => {
    const result = annotateDuplicates(
      [
        candidate('2026-10-12', 11000, '엔에이치엔한국사이버결제', { sourceIndex: 0 }),
        candidate('2026-10-12', 11000, '엔에이치엔한국사이버결제 주식회사', { sourceIndex: 0 }),
        candidate('2026-10-12', 11000, '엔에이치엔한국사이버결제 주식회사', { sourceIndex: 1 }),
        candidate('2026-10-12', 11000, '엔에이치엔한국사이버결제', { sourceIndex: 1 }),
        candidate('2026-10-12', 11000, '엔에이치엔한국사이버결제', { sourceIndex: 1 }),
      ],
      []
    );
    assert.deepEqual(kinds(result), [null, null, 'batch', 'batch', null]);
  });

  it('첨부 순번이 없는 내역(텍스트 입력)은 묶음 중복 검사에서 빠진다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-02', 9000, '점심'), candidate('2026-12-02', 9000, '점심')],
      []
    );
    assert.deepEqual(kinds(result), [null, null]);
  });

  it('묶음 중복으로 빠진 내역은 기존 내역을 가져가지 않는다', () => {
    const result = annotateDuplicates(
      [
        candidate('2026-12-02', 15000, '택시', { sourceIndex: 0 }),
        candidate('2026-12-02', 15000, '택시', { sourceIndex: 1 }),
      ],
      [existing('e1', '2026-12-02', 15000, '택시')]
    );
    assert.deepEqual(kinds(result), ['existing', 'batch']);
  });
});

describe('annotateDuplicates — 내역 나누기 묶음', () => {
  const part = (id: string, date: string, amount: number, category: string, total: number) =>
    ({
      ...existing(id, date, amount, '코스트코'),
      category,
      splitGroup: { id: 'g1', total },
    }) as CashbookEntry;

  it('나눈 내역은 원래 금액의 한 건으로 짝짓는다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-14', 140000, '코스트코')],
      [
        part('p1', '2026-12-14', 92000, '식비', 140000),
        part('p2', '2026-12-14', 48000, '소모품', 140000),
      ]
    );
    assert.equal(result[0]?.kind, 'existing');
    assert.equal(result[0]?.existingId, 'p1');
    assert.equal(result[0]?.matchedCategory, '식비, 소모품');
  });

  it('묶음의 낱개 금액과는 짝짓지 않는다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-14', 48000, '다이소')],
      [
        part('p1', '2026-12-14', 92000, '식비', 140000),
        part('p2', '2026-12-14', 48000, '소모품', 140000),
      ]
    );
    assert.deepEqual(kinds(result), [null]);
  });

  it('묶음 하나는 새 내역 한 건하고만 짝짓는다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-14', 140000, '코스트코'), candidate('2026-12-14', 140000, '코스트코')],
      [
        part('p1', '2026-12-14', 92000, '식비', 140000),
        part('p2', '2026-12-14', 48000, '소모품', 140000),
      ]
    );
    assert.deepEqual(kinds(result), ['existing', null]);
  });

  it('낱개가 지워져도 남은 내역이 원래 금액으로 짝짓는다', () => {
    const result = annotateDuplicates(
      [candidate('2026-12-14', 140000, '코스트코')],
      [part('p1', '2026-12-14', 92000, '식비', 140000)]
    );
    assert.equal(result[0]?.kind, 'existing');
  });
});

describe('isSelectedByDefault', () => {
  it('중복이 아니고 카드대금도 아니면 기본으로 넣는다', () => {
    assert.equal(isSelectedByDefault({}, null), true);
    assert.equal(
      isSelectedByDefault({}, { kind: 'similar', existingId: 'e1', existingDate: '2026-12-02' }),
      true
    );
  });

  it('카드대금 출금은 중복이 아니어도 기본으로 뺀다', () => {
    assert.equal(isSelectedByDefault({ isCardPayment: true }, null), false);
  });

  it('중복(기존 내역·겹쳐 찍힘)은 뺀다', () => {
    assert.equal(
      isSelectedByDefault({}, { kind: 'existing', existingId: 'e1', existingDate: '2026-12-02' }),
      false
    );
  });
});
