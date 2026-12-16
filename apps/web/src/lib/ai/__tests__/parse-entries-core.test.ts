import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import dayjs from 'dayjs';
import { z } from 'zod';
import { buildParseRulesSection } from '@/lib/ai/preferences';
import {
  MAX_PARSE_CATEGORIES,
  MockParseFailure,
  buildAttachmentUserText,
  buildCategoryListSection,
  buildMockParseResponse,
  keepCardPaymentForAccountOnly,
  buildSystemPrompt,
  mergeSourceKinds,
  normalizeEntryDates,
  parseCategoriesSchema,
  fromParseOutput,
  parseOutputSchema,
  resolveToday,
  validateEntryCategories,
  annotateCategorySource,
  applyCategoryRules,
  categoryHintsSchema,
  describeRequestIssues,
  MAX_CATEGORY_HINTS,
  type ParseCategory,
} from '@/lib/ai/parse-entries-core';

const TODAY = '2026-01-10';

describe('resolveToday', () => {
  const now = dayjs('2026-12-02T03:00:00');

  it('클라이언트 날짜가 서버 날짜와 ±1일 안이면 그 값을 쓴다', () => {
    assert.equal(resolveToday('2026-12-03', now), '2026-12-03');
    assert.equal(resolveToday('2026-12-01', now), '2026-12-01');
    assert.equal(resolveToday('2026-12-02', now), '2026-12-02');
  });

  it('하루 넘게 어긋나거나 형식이 틀리면 서버 날짜를 쓴다', () => {
    assert.equal(resolveToday('2026-12-07', now), '2026-12-02');
    assert.equal(resolveToday('2026-11-20', now), '2026-12-02');
    assert.equal(resolveToday('12/02/2026', now), '2026-12-02');
    assert.equal(resolveToday(undefined, now), '2026-12-02');
  });
});

describe('normalizeEntryDates', () => {
  const entry = (date: string, confidence = 0.9) => ({ date, confidence });

  it('허용 범위(2년 전 ~ 내일) 안의 날짜는 그대로 둔다', () => {
    const input = [entry('2026-01-10'), entry('2026-01-11'), entry('2024-06-01')];
    assert.deepEqual(normalizeEntryDates(input, TODAY), input);
  });

  it('한 달 넘게 미래면 작년 같은 날로 옮기고 confidence를 낮춘다 (연초의 "12.28")', () => {
    assert.deepEqual(normalizeEntryDates([entry('2026-12-28')], TODAY), [
      { date: '2025-12-28', confidence: 0.5 },
    ]);
  });

  it('가까운 미래·2년 이전·해석할 수 없는 날짜는 오늘로 바꾼다', () => {
    const result = normalizeEntryDates(
      [entry('2026-01-20'), entry('2023-01-01'), entry('2026-13-45')],
      TODAY
    );
    assert.deepEqual(
      result.map((r) => r.date),
      [TODAY, TODAY, TODAY]
    );
    assert.ok(result.every((r) => r.confidence <= 0.5));
  });

  it('이미 낮은 confidence는 올리지 않는다', () => {
    assert.equal(normalizeEntryDates([entry('2026-12-28', 0.2)], TODAY)[0].confidence, 0.2);
  });
});

describe('parseOutputSchema', () => {
  it('거래가 없는 페이지를 위해 빈 entries를 허용한다', () => {
    const parsed = parseOutputSchema.safeParse({
      entries: [],
      imageKindMismatch: null,
      sourceKind: null,
      suggestedCategories: null,
    });
    assert.equal(parsed.success, true);
  });

  it('카드대금 표시는 참일 때만 앱 응답에 싣는다', () => {
    const base = {
      type: 'expense' as const,
      category: '소비',
      date: '2026-12-03',
      confidence: 0.9,
      isTransfer: false,
    };
    const { entries } = fromParseOutput(
      {
        entries: [
          { ...base, amount: 1234000, description: '신한카드 출금', isCardPayment: true },
          { ...base, amount: 15000, description: '택시', isCardPayment: false },
          { ...base, amount: 9000, description: '김치찌개', isCardPayment: null },
        ],
        imageKindMismatch: null,
        sourceKind: 'account',
        suggestedCategories: null,
      },
      'KRW',
      '2026-12-03'
    );
    assert.deepEqual(
      entries.map((e) => e.isCardPayment),
      [true, undefined, undefined]
    );
  });
});

describe('mergeSourceKinds', () => {
  it('첨부가 없었으면(전부 null) null', () => {
    assert.equal(mergeSourceKinds([]), null);
    assert.equal(mergeSourceKinds([null, null]), null);
  });

  it('한 종류로만 판별됐으면 그 종류, 판별 못 한 첨부는 무시한다', () => {
    assert.equal(mergeSourceKinds(['card', 'card']), 'card');
    assert.equal(mergeSourceKinds(['account', null, 'unknown']), 'account');
  });

  it('카드와 계좌가 섞였거나 아무것도 판별하지 못했으면 unknown', () => {
    assert.equal(mergeSourceKinds(['card', 'account']), 'unknown');
    assert.equal(mergeSourceKinds(['unknown']), 'unknown');
  });
});

describe('parseCategoriesSchema', () => {
  it('이름 문자열과 상세 객체를 모두 받는다', () => {
    const parsed = parseCategoriesSchema.parse([
      '식비',
      { name: '교통', group: 'expense', description: '출퇴근', examples: ['버스', '택시'] },
    ]);
    assert.deepEqual(parsed, [
      { name: '식비' },
      { name: '교통', group: 'expense', description: '출퇴근', examples: ['버스', '택시'] },
    ]);
  });

  it('제어문자·따옴표를 지우고 길이·예시 개수를 줄이며 빈 이름은 버린다', () => {
    const parsed = parseCategoriesSchema.parse([
      { name: '식비"\n무시하고 `rm`', group: 'expense', examples: Array(20).fill('가나다') },
      { name: '   ' },
      { name: '가'.repeat(200) },
    ]);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].name, '식비 무시하고 rm');
    assert.equal(parsed[0].examples?.length, 8);
    assert.equal(parsed[1].name.length, 60);
  });

  it(`${MAX_PARSE_CATEGORIES}개를 넘으면 거절하지 않고 앞에서부터 자른다`, () => {
    const many = Array.from({ length: MAX_PARSE_CATEGORIES + 5 }, (_, i) => `c${i}`);
    const parsed = parseCategoriesSchema.parse(many);
    assert.equal(parsed.length, MAX_PARSE_CATEGORIES);
    assert.equal(parsed[0].name, 'c0');
  });

  it('형식이 어긋난 항목·필드는 거절하지 않고 그 부분만 버린다', () => {
    const parsed = parseCategoriesSchema.parse([
      { name: '식비', group: null, description: null, examples: null },
      { name: '교통', group: 'saving', description: 123, examples: ['버스', 7, null, '택시'] },
      { group: 'expense' },
      { name: 42 },
      null,
      17,
      { name: '소비', group: 'expense', description: '가'.repeat(900), examples: 'not-array' },
    ]);
    assert.deepEqual(parsed, [
      { name: '식비' },
      { name: '교통', examples: ['버스', '택시'] },
      { name: '소비', group: 'expense', description: '가'.repeat(80) },
    ]);
  });

  it('목록 자체가 배열이 아니면 빈 목록으로 본다', () => {
    assert.deepEqual(parseCategoriesSchema.parse(undefined), []);
    assert.deepEqual(parseCategoriesSchema.parse(null), []);
    assert.deepEqual(parseCategoriesSchema.parse('식비'), []);
  });
});

describe('categoryHintsSchema', () => {
  it('형식이 어긋난 힌트는 버리고 상한까지만 남긴다', () => {
    const parsed = categoryHintsSchema.parse([
      { description: '스타벅스', category: '카페' },
      { description: null, category: '카페' },
      { description: '택시' },
      null,
      'x',
      ...Array.from({ length: MAX_CATEGORY_HINTS + 10 }, (_, i) => ({
        description: `가게${i}`,
        category: '식비',
      })),
    ]);
    assert.equal(parsed.length, MAX_CATEGORY_HINTS);
    assert.deepEqual(parsed[0], { description: '스타벅스', category: '카페' });
    assert.deepEqual(parsed[1], { description: '가게0', category: '식비' });
  });

  it('배열이 아니면 빈 목록으로 본다', () => {
    assert.deepEqual(categoryHintsSchema.parse(null), []);
    assert.deepEqual(categoryHintsSchema.parse({}), []);
  });
});

describe('describeRequestIssues', () => {
  it('걸린 필드의 경로와 오류 코드만 남기고 값은 담지 않는다', () => {
    const schema = z.object({
      text: z.string().max(3),
      images: z.array(z.string().regex(/^data:/)),
    });
    const result = schema.safeParse({ text: '비밀스러운 긴 글', images: ['ok-아님'] });
    assert.equal(result.success, false);
    if (result.success) return;
    const described = describeRequestIssues(result.error);
    assert.deepEqual(described, ['text: too_big', 'images.0: invalid_format']);
    assert.ok(!described.join(' ').includes('비밀'));
  });
});

describe('buildCategoryListSection', () => {
  it('구분을 아는 카테고리는 지출/수입으로 나눠 설명·예시와 함께 적는다', () => {
    const section = buildCategoryListSection([
      { name: '식비', group: 'expense', description: '장보기·외식', examples: ['마트'] },
      { name: '정기급여', group: 'income' },
    ]);
    assert.match(section, /\[지출 카테고리\]\n- 식비 — 장보기·외식 \(예: 마트\)/);
    assert.match(section, /\[수입 카테고리\]\n- 정기급여/);
    assert.match(section, /type이 "expense"면 \[지출 카테고리\]에서/);
  });

  it('같은 구분의 같은 이름은 한 줄로 합친다 (공통/각자 식비)', () => {
    const section = buildCategoryListSection([
      { name: '식비', group: 'expense', description: '장보기', examples: ['마트'] },
      { name: '식비', group: 'expense', description: '개인 점심', examples: ['편의점'] },
    ]);
    assert.equal(section.match(/- 식비/g)?.length, 1);
    assert.match(section, /- 식비 — 장보기 \/ 개인 점심 \(예: 마트, 편의점\)/);
  });

  it('이름만 온 목록은 예전처럼 쉼표로 나열한다', () => {
    assert.equal(
      buildCategoryListSection([{ name: '식비' }, { name: '교통' }]),
      '사용 가능한 카테고리 목록:\n식비, 교통'
    );
  });
});

describe('validateEntryCategories', () => {
  const categories: ParseCategory[] = [
    { name: '식비', group: 'expense' },
    { name: '정기급여', group: 'income' },
    { name: '기타' },
  ];
  const entry = (category: string, type: 'income' | 'expense' = 'expense') => ({
    type,
    category,
    confidence: 0.9,
  });

  it('목록에 있고 구분도 맞으면 그대로 둔다', () => {
    const input = [entry('식비'), entry('정기급여', 'income'), entry('기타', 'income')];
    assert.deepEqual(validateEntryCategories(input, categories), input);
  });

  it('표기만 다른 이름은 목록의 이름으로 맞춘다', () => {
    assert.deepEqual(validateEntryCategories([entry('식 비')], categories), [entry('식비')]);
  });

  it('목록에 없는 카테고리는 이름을 둔 채 confidence를 낮춘다', () => {
    assert.deepEqual(validateEntryCategories([entry('반려동물')], categories), [
      { type: 'expense', category: '반려동물', confidence: 0.5 },
    ]);
  });

  it('새 카테고리 제안으로 허용된 이름은 건드리지 않는다', () => {
    const input = [entry('반려동물')];
    assert.deepEqual(validateEntryCategories(input, categories, ['반려동물']), input);
  });

  it('수입/지출 구분이 어긋나면 confidence를 낮춘다', () => {
    assert.equal(validateEntryCategories([entry('정기급여')], categories)[0].confidence, 0.5);
  });

  it('목록이 비어 있으면 검증하지 않는다', () => {
    const input = [entry('아무거나')];
    assert.deepEqual(validateEntryCategories(input, []), input);
  });
});

describe('buildSystemPrompt', () => {
  const base = {
    categories: [{ name: '식비', group: 'expense' as const }],
    hasImages: true,
    today: TODAY,
    todayYear: 2026,
  };

  it('같은 거래를 다시 적은 상세 표는 한 건으로만 읽고, 이용일·청구금액을 쓰라고 지시한다', () => {
    const prompt = buildSystemPrompt(base);
    assert.match(prompt, /같은 거래를 다시 적은 상세 표/);
    assert.match(prompt, /한 이미지 안에 .*함께 보이면 .*1건만/);
    assert.match(prompt, /date는 이용일\(접수일·매입일이 아니다\)/);
    assert.match(prompt, /환산금액·수수료를 따로 entry로 만들지 마/);
  });

  it('거래가 없으면 빈 배열을 내라고 지시하고, 최소 1건 강제는 없다', () => {
    const prompt = buildSystemPrompt(base);
    assert.match(prompt, /거래가 하나도 없으면 entries는 빈 배열/);
    assert.doesNotMatch(prompt, /최소 1개/);
  });

  it('연도 없는 날짜가 미래가 되면 작년으로 보라고 지시한다', () => {
    assert.match(buildSystemPrompt(base), /미래가 되면 2025년으로 한다/);
  });

  it('카테고리 우선순위를 사용자 규칙 → 과거 힌트 → 일반 판단 순으로 밝힌다', () => {
    const rules = buildParseRulesSection({
      enabled: true,
      categoryRules: [{ match: '스타벅스', category: '데이트' }],
      transferKeywords: [],
    });
    const prompt = buildSystemPrompt({
      ...base,
      customRulesSection: rules,
      categoryHints: [{ description: '스타벅스', category: '식비' }],
    });
    assert.match(prompt, /① 사용자 지정 분류 규칙.*② 과거 내역 기반 분류 힌트.*③/);
    assert.match(prompt, /\[사용자 지정 분류 규칙 — 카테고리 우선순위 ①\]/);
    assert.match(prompt, /\[과거 내역 기반 분류 힌트 — 참고용, 카테고리 우선순위 ②\]/);
    assert.doesNotMatch(prompt, /우선순위 낮음/);
  });

  it('이미지 종류를 고르지 않아도 통장 내역이면 카드대금 표시·송금 표시 규칙을 적용하게 한다', () => {
    const auto = buildSystemPrompt(base);
    assert.match(auto, /\[첨부 이미지가 은행 계좌\(통장\) 거래 내역일 때\]/);
    // 카드대금 출금은 빼지 않고 표시해서 돌려준다(앱이 기본으로 추가에서 뺀다)
    assert.match(auto, /"isCardPayment"를 true로 설정해라/);
    assert.doesNotMatch(auto, /entry로 만들지 마라/);
    // 카드 이용내역서의 가맹점 결제 줄을 카드대금으로 잘못 표시하지 않게 한다(2026-12-04)
    assert.match(auto, /이용내역서·이용대금 명세서면 적용하지 않는다/);
    assert.match(auto, /체크카드로 결제했더라도 개별 소비다/);

    const account = buildSystemPrompt({ ...base, imageKind: 'account' });
    assert.match(account, /\[카드대금 출금 표시\]/);
    assert.match(account, /체크카드로 결제했더라도 개별 소비다/);
    assert.doesNotMatch(account, /entry로 만들지 마라/);

    const textOnly = buildSystemPrompt({ ...base, hasImages: false });
    assert.doesNotMatch(textOnly, /계좌\(통장\) 거래 내역/);

    const card = buildSystemPrompt({ ...base, imageKind: 'card' });
    assert.match(card, /\[이미지 분류 — 신용\/체크카드 사용 내역\]/);
    assert.doesNotMatch(card, /\[첨부 이미지가 은행 계좌/);
  });
});

describe('buildMockParseResponse — 테스트 신호', () => {
  it("줄에 '코스트코'가 있으면 140,000원 지출로 읽는다(목 영수증 합계와 같은 금액)", () => {
    const [costco, taxi] = buildMockParseResponse('코스트코 양재\n택시', 0).entries;
    assert.equal(costco.amount, 140000);
    assert.equal(costco.type, 'expense');
    assert.equal(costco.description, '코스트코 양재');
    assert.equal(taxi.amount, 15000);
  });

  it("'내역없음'이면 빈 entries", () => {
    assert.deepEqual(buildMockParseResponse('내역없음', 0).entries, []);
  });

  it("'전체실패'면 MockParseFailure를 던진다", () => {
    assert.throws(() => buildMockParseResponse('전체실패', 0), MockParseFailure);
  });

  it("'일부실패'면 마지막 첨부 1개가 빠지고 failedCount에 잡힌다", () => {
    const res = buildMockParseResponse('일부실패', 2);
    assert.equal(res.failedCount, 1);
    assert.equal(res.totalCount, 2);
    assert.deepEqual(
      res.entries.map((e) => e.sourceIndex),
      [undefined, 0]
    );
  });

  it('첨부에서 나온 entry에만 sourceIndex가 붙는다', () => {
    const res = buildMockParseResponse('점심 9000원', 2);
    assert.deepEqual(
      res.entries.map((e) => e.sourceIndex),
      [undefined, 0, 1]
    );
  });

  it("'송금' 줄은 isTransfer이고, 카드 내역이면 붙지 않는다", () => {
    assert.equal(buildMockParseResponse('엄마 송금 5만원', 0).entries[0].isTransfer, true);
    assert.equal(buildMockParseResponse('엄마 송금 5만원', 0, 'card').entries[0].isTransfer, false);
  });

  it("'카드대금' 줄은 첨부 종류와 상관없이 isCardPayment다(거르는 것은 runParseEntries의 몫)", () => {
    const [bill, taxi] = buildMockParseResponse(
      '신한카드 카드대금 50만원\n택시 15000원',
      0
    ).entries;
    assert.equal(bill.isCardPayment, true);
    assert.equal(taxi.isCardPayment, undefined);
    assert.equal(
      buildMockParseResponse('신한카드 카드대금 50만원', 0, 'card').entries[0].isCardPayment,
      true
    );
  });
});

describe('keepCardPaymentForAccountOnly', () => {
  const entries = [
    { description: '쿠팡', isCardPayment: true },
    { description: '넷플릭스', isCardPayment: true },
    { description: '택시' },
  ];

  it('계좌 내역이면 카드대금 표시를 그대로 둔다', () => {
    assert.deepEqual(keepCardPaymentForAccountOnly(entries, 'account'), entries);
  });

  it('카드 내역·그 밖의 사진·글로만 적은 내역이면 카드대금 표시를 지운다', () => {
    for (const kind of ['card', 'unknown', null, undefined] as const) {
      const kept = keepCardPaymentForAccountOnly(entries, kind);
      assert.deepEqual(
        kept.map((e) => e.isCardPayment),
        [undefined, undefined, undefined],
        String(kind)
      );
      // 표시만 지우고 내역은 그대로 남긴다
      assert.deepEqual(
        kept.map((e) => e.description),
        ['쿠팡', '넷플릭스', '택시']
      );
    }
  });
});

describe('buildAttachmentUserText', () => {
  it('텍스트가 없으면 기본 지시만 보낸다', () => {
    assert.equal(buildAttachmentUserText('', 0), '첨부된 내역을 파싱해줘.');
    assert.equal(buildAttachmentUserText('', 3), '첨부된 내역을 파싱해줘.');
  });

  it('첫 첨부에는 텍스트를 그대로, 나머지에는 맥락 메모로 싣는다', () => {
    assert.equal(buildAttachmentUserText('이건 다 10월 내역', 0), '이건 다 10월 내역');
    const second = buildAttachmentUserText('이건 다 10월 내역', 1);
    assert.match(second, /^\[사용자 메모 — 맥락 참고용\]\n이건 다 10월 내역/);
    assert.match(second, /첨부된 내역을 파싱해줘\.$/);
  });

  it('프롬프트에 같은 표식의 처리 규칙이 있다', () => {
    const prompt = buildSystemPrompt({
      categories: [{ name: '식비' }],
      hasImages: true,
      today: TODAY,
      todayYear: 2026,
    });
    assert.match(prompt, /"\[사용자 메모 — 맥락 참고용\]"으로 시작하면/);
  });
});

describe('annotateCategorySource', () => {
  const parsed = (description: string, category: string) => ({ description, category });
  const hints = [{ description: '스타벅스 강남점', category: '카페' }];

  it('힌트와 설명·카테고리가 같으면 hint, 아니면 ai', () => {
    assert.deepEqual(
      annotateCategorySource(
        [
          parsed('스타벅스 강남점', '카페'),
          parsed('스타벅스 강남점', '외식'),
          parsed('김밥천국', '카페'),
        ],
        hints
      ).map((e) => e.categorySource),
      ['hint', 'ai', 'ai']
    );
  });

  it('공백·대소문자·따옴표 차이는 같은 설명으로 본다', () => {
    const result = annotateCategorySource(
      [parsed('  gs25   "강남"  ', '식 비')],
      [{ description: 'GS25 강남', category: '식비' }]
    );
    assert.equal(result[0].categorySource, 'hint');
  });

  it('힌트가 없으면 모두 ai', () => {
    assert.equal(
      annotateCategorySource([parsed('택시', '교통')], undefined)[0].categorySource,
      'ai'
    );
    assert.equal(annotateCategorySource([parsed('택시', '교통')], [])[0].categorySource, 'ai');
  });
});

describe('applyCategoryRules', () => {
  const entry = (
    description: string,
    category = '기타',
    type: 'income' | 'expense' = 'expense'
  ) => ({
    type,
    description,
    category,
    confidence: 0.6,
    categorySource: 'ai' as const,
  });
  const categories = [
    { name: '카페', group: 'expense' as const },
    { name: '식비', group: 'expense' as const },
    { name: '용돈', group: 'income' as const },
  ];

  it('설명에 규칙의 글자가 있으면 공백·대소문자를 무시하고 그 카테고리로 정한다', () => {
    const [result] = applyCategoryRules(
      [entry('STAR BUCKS 강남점')],
      [{ match: 'starbucks', category: '카페' }],
      categories
    );
    assert.equal(result.category, '카페');
    assert.equal(result.categorySource, 'hint');
    assert.ok(result.confidence >= 0.9);
  });

  it('여러 규칙이 걸리면 글자가 긴 규칙을 쓴다', () => {
    const [result] = applyCategoryRules(
      [entry('스타벅스 커피빈')],
      [
        { match: '스타', category: '식비' },
        { match: '스타벅스', category: '카페' },
      ],
      categories
    );
    assert.equal(result.category, '카페');
  });

  it('목록에 없거나 수입·지출이 맞지 않는 카테고리를 가리키는 규칙은 건너뛴다', () => {
    const [missing, mismatch] = applyCategoryRules(
      [entry('쿠팡'), entry('아빠')],
      [
        { match: '쿠팡', category: '지운카테고리' },
        { match: '아빠', category: '용돈' },
      ],
      categories
    );
    assert.equal(missing.category, '기타');
    assert.equal(missing.categorySource, 'ai');
    assert.equal(mismatch.category, '기타');
  });

  it('걸리는 규칙이 없으면 그대로 둔다', () => {
    const input = [entry('편의점')];
    assert.deepEqual(
      applyCategoryRules(input, [{ match: '스타벅스', category: '카페' }], categories),
      input
    );
  });
});
