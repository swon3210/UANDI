import { z } from 'zod';
import { cashbookDestinationSchema } from '@/lib/cashbook-routes';
import {
  CATEGORY_ICON_KEYS,
  MAX_ENTRIES,
  MAX_PARSE_TEXT_LENGTH,
  MAX_PDF_PAGES_PER_REQUEST,
  SOURCE_KINDS,
} from '@/lib/ai/parse-entries-core';

/**
 * 말랑이 대화의 요청·응답 규약 (docs/pages/inner/cashbook-assistant.md 「대화 API」).
 *
 * 서버(`/api/ai/assistant`)는 모델이 고른 **동작**을 돌려주기만 하고, 실행은 브라우저가 한다.
 * 브라우저는 받은 동작을 `assistantActionSchema`로 다시 검증한 뒤에만 쓴다 — 서버가 이미 걸렀더라도
 * 이 검증을 통과하지 못한 동작은 버린다.
 */

/** 한 번에 보내는 메시지 길이 상한 (파싱 입력과 같다) */
export const ASSISTANT_MESSAGE_MAX = MAX_PARSE_TEXT_LENGTH;
/** 모델에 함께 보내는 지난 대화 수 */
export const ASSISTANT_HISTORY_MAX = 12;

/** 예산 한 건의 상한. `services/annual-plan.ts`의 BUDGET_AMOUNT_MAX와 같다. */
export const ASSISTANT_BUDGET_MAX = 1_000_000_000;

export const CATEGORY_SUB_GROUPS = [
  'regular_income',
  'irregular_income',
  'fixed_expense',
  'variable_common',
  'variable_personal',
  'saving',
] as const;

// ── 요청 ──

export type AssistantHistoryItem = { role: 'user' | 'assistant'; text: string };

/** 모델이 카테고리를 이름으로 고를 수 있게 넘기는 목록 */
export type AssistantCategory = {
  name: string;
  group: 'income' | 'expense';
  subGroup: (typeof CATEGORY_SUB_GROUPS)[number];
  /** 하위 카테고리면 부모 이름 */
  parentName: string | null;
  description?: string;
  examples?: string[];
};

export type AssistantRequest = {
  message: string;
  history: AssistantHistoryItem[];
  categories: AssistantCategory[];
  /** 첨부 이미지(data URL) */
  images?: string[];
  /** 이용내역서 PDF — 페이지별 렌더링 이미지 */
  pdfs?: { name: string; pages: string[] }[];
  /** 내역을 나누는 데 쓸 영수증·주문 내역 사진(한 결제). 내역으로 읽지 않는다 */
  receiptImages?: string[];
  /** 과거 내역 기반 "설명 → 카테고리" 힌트 */
  categoryHints?: { description: string; category: string }[];
  /** 기기 로컬 날짜 (YYYY-MM-DD) */
  today?: string;
  /** 기기 시간대의 UTC 차이(분, 한국은 540). 데이터를 읽을 때 날짜 경계를 기기 기준으로 맞춘다 */
  utcOffsetMinutes?: number;
};

// ── AI 설정 변경 ──

/** 섹션별로 바꿀 수 있는 옵션과 값. enabled는 'true' / 'false' */
export const AI_OPTION_VALUES = {
  analyzeSpending: {
    enabled: ['true', 'false'],
    tone: ['friendly', 'concise', 'strict'],
    focus: ['saving', 'investment', 'balanced'],
    length: ['short', 'normal', 'detailed'],
  },
  // 거래 파싱(분류 규칙·송금 키워드)은 켜기 스위치 없이 늘 적용되므로 바꿀 옵션이 없다
} as const satisfies Record<string, Record<string, readonly string[]>>;

export type AiOptionSection = keyof typeof AI_OPTION_VALUES;

export function isValidAiOption(section: string, field: string, value: string): boolean {
  const fields = (AI_OPTION_VALUES as Record<string, Record<string, readonly string[]>>)[section];
  return !!fields?.[field]?.includes(value);
}

const ruleText = (max: number) => z.string().trim().min(1).max(max);

export const assistantAiSettingChangeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('addCategoryRule'),
    match: ruleText(40),
    category: ruleText(60),
  }),
  // 지울 때는 글자만으로 찾는다(카테고리는 확인 카드가 지금 저장된 값으로 보여 준다)
  z.object({
    kind: z.literal('removeCategoryRule'),
    match: ruleText(40),
    category: ruleText(60).optional(),
  }),
  z.object({
    kind: z.enum(['addTransferKeyword', 'removeTransferKeyword']),
    keyword: ruleText(20),
  }),
  z
    .object({
      kind: z.literal('setOption'),
      section: z.enum(['analyzeSpending']),
      field: z.enum(['enabled', 'tone', 'focus', 'length']),
      value: z.string(),
    })
    .refine((v) => isValidAiOption(v.section, v.field, v.value), {
      message: 'unknown option value',
    }),
]);

export type AssistantAiSettingChange = z.infer<typeof assistantAiSettingChangeSchema>;

// ── 동작 ──

const categoryName = z.string().trim().min(1).max(60);
const subGroupEnum = z.enum(CATEGORY_SUB_GROUPS);
const iconEnum = z.enum(CATEGORY_ICON_KEYS);

const actionEntrySchema = z.object({
  type: z.enum(['income', 'expense']),
  amount: z.number().int().positive(),
  category: categoryName,
  description: z.string().max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  confidence: z.number().min(0).max(1),
  isTransfer: z.boolean().optional(),
  isCardPayment: z.boolean().optional(),
  sourceIndex: z.number().int().min(0).optional(),
  // 카테고리 출처(서버가 붙인다). 그대로 저장하면 내역에 남아 다음 힌트에서 'ai' 분류를 뺀다.
  categorySource: z.enum(['ai', 'hint']).optional(),
});

export type AssistantActionEntry = z.infer<typeof actionEntrySchema>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * 고치거나 지울 내역을 찾는 조건. 말랑이는 내역을 볼 수 없으므로 조건만 정하고,
 * 실제로 찾는 일은 브라우저가 한다(`lib/assistant/entry-edit.ts`).
 * 기간은 month 또는 startDate+endDate. 둘 다 없으면 최근 몇 달에서 찾는다.
 */
export const entryEditFilterSchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
      .nullable(),
    startDate: isoDate.nullable(),
    endDate: isoDate.nullable(),
    type: z.enum(['income', 'expense']).nullable(),
    category: categoryName.nullable(),
    /** 내역 내용(가맹점·메모)에 들어 있는 글자 */
    keyword: z.string().trim().min(1).max(40).nullable(),
    /** 금액(통화의 최소 단위 정수) */
    amount: z.number().int().positive().nullable(),
  })
  .refine((f) => (f.startDate === null) === (f.endDate === null), {
    message: 'startDate and endDate go together',
  })
  .refine((f) => f.startDate === null || f.endDate === null || f.startDate <= f.endDate, {
    message: 'startDate after endDate',
  });

export type EntryEditFilter = z.infer<typeof entryEditFilterSchema>;

/** 내역 수정으로 바꿀 값. 바꾸지 않는 값은 null */
export const entryEditChangesSchema = z
  .object({
    type: z.enum(['income', 'expense']).nullable(),
    category: categoryName.nullable(),
    categorySubGroup: z.enum(CATEGORY_SUB_GROUPS).nullable(),
    amount: z.number().int().positive().nullable(),
    date: isoDate.nullable(),
    description: z.string().trim().max(200).nullable(),
  })
  .refine(
    (c) =>
      c.type !== null ||
      c.category !== null ||
      c.amount !== null ||
      c.date !== null ||
      c.description !== null,
    { message: 'nothing to change' }
  );

export type EntryEditChanges = z.infer<typeof entryEditChangesSchema>;

/** 정기 발생 주기(개월): 매월·격월·분기·반기·매년. 설정 화면의 선택지와 같다 */
export const RECURRENCE_INTERVALS = [1, 2, 3, 6, 12] as const;

/**
 * 고정 지출·정기 수입의 정기 발생으로 바꿀 값. 말하지 않은 값은 null(지금 값 또는 기본값을 쓴다).
 * 발생일은 매달 며칠(dayOfMonth) 또는 몇째 주 무슨 요일(week + weekday) 가운데 하나다.
 */
export const recurrenceChangesSchema = z
  .object({
    dayOfMonth: z.number().int().min(1).max(31).nullable(),
    /** 몇째 주(1~5, -1 = 마지막 주) */
    week: z
      .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(-1)])
      .nullable(),
    /** 요일(1=월 ~ 7=일) */
    weekday: z.number().int().min(1).max(7).nullable(),
    intervalMonths: z
      .number()
      .int()
      .refine((n) => (RECURRENCE_INTERVALS as readonly number[]).includes(n))
      .nullable(),
    /** 격월 이상일 때 발생하는 달의 기준(YYYY-MM) */
    anchorMonth: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
      .nullable(),
    /** 예상 금액(통화의 최소 단위 정수) */
    expectedAmount: z.number().int().min(0).max(ASSISTANT_BUDGET_MAX).nullable(),
    /** 며칠 전에 알릴지(0 = 당일) */
    leadDays: z.number().int().min(0).max(7).nullable(),
    autoRecord: z.boolean().nullable(),
    /** 자동 기록 내역의 작성자: 말한 사람(me) 또는 짝꿍(partner) */
    payer: z.enum(['me', 'partner']).nullable(),
  })
  .refine((c) => c.dayOfMonth === null || (c.week === null && c.weekday === null), {
    message: 'dayOfMonth and week/weekday are exclusive',
  });

export type RecurrenceChanges = z.infer<typeof recurrenceChangesSchema>;

/** 계획 이름 상한. 현금흐름 계획 시트(`ForecastPlanForm`)와 같다 */
export const ASSISTANT_PLAN_NAME_MAX = 30;

const planName = z.string().trim().min(1).max(ASSISTANT_PLAN_NAME_MAX);

/** 고치거나 지울 계획을 찾는 조건: 이름(설명에 들어 있는 글자)과, 말했으면 그 날짜 */
const planTargetSchema = z.object({
  name: planName,
  date: isoDate.nullable(),
});

/** 계획 수정으로 바꿀 값. 바꾸지 않는 값은 null */
export const planChangesSchema = z
  .object({
    name: planName.nullable(),
    type: z.enum(['income', 'expense']).nullable(),
    amount: z.number().int().positive().max(ASSISTANT_BUDGET_MAX).nullable(),
    date: isoDate.nullable(),
    category: categoryName.nullable(),
  })
  .refine(
    (c) =>
      c.name !== null ||
      c.type !== null ||
      c.amount !== null ||
      c.date !== null ||
      c.category !== null,
    { message: 'nothing to change' }
  );

export type PlanChanges = z.infer<typeof planChangesSchema>;

/**
 * 한 턴이 돌려줄 수 있는 내역 수의 상한. 첨부는 한 장(한 쪽)마다 따로 읽어 합치므로
 * 호출 하나의 상한(MAX_ENTRIES)이 아니라 첨부 수(이미지 10장 + PDF 쪽수)만큼 곱한 값이다.
 * MAX_ENTRIES로 묶어 두면 빽빽한 내역을 여러 장 올렸을 때 읽은 결과를 통째로 버리게 된다.
 */
export const ASSISTANT_ENTRIES_MAX = MAX_ENTRIES * (10 + MAX_PDF_PAGES_PER_REQUEST);

/** 콕 찌르기 문구 상한. 대시보드 콕 찌르기 입력(`NUDGE_MAX_MESSAGE`)과 같다 */
export const ASSISTANT_NUDGE_MESSAGE_MAX = 100;

/** 내역 목록 카드에 담는 건수 상한. 서버의 read_entries 상한(20)과 같다 */
export const ASSISTANT_ENTRY_LIST_MAX = 20;

/** 말랑이가 읽은 내역 목록. 금액은 커플 통화의 최소 단위, 작성자는 말한 사람 기준 */
export const assistantEntryListSchema = z.object({
  entries: z
    .array(
      z.object({
        date: isoDate,
        type: z.enum(['income', 'expense']),
        category: z.string().max(60),
        description: z.string().max(200),
        amount: z.number().int().min(0),
        author: z.enum(['me', 'partner']),
      })
    )
    .max(ASSISTANT_ENTRY_LIST_MAX),
  matchedCount: z.number().int().min(0),
});

export type AssistantEntryList = z.infer<typeof assistantEntryListSchema>;

/**
 * 모델이 고른 동작. 브라우저는 이 스키마를 통과한 것만 실행(또는 확인 카드로 표시)한다.
 * 이동 대상은 `cashbookDestinationSchema`라 가계부 밖 주소는 들어올 수 없다.
 */
export const assistantActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('navigate'), destination: cashbookDestinationSchema }),
  /**
   * 데이터를 읽고 답한 뒤 붙이는 "자세히 보기". 답(글)은 스트림으로 이미 받았고, 이 동작은
   * 그 근거가 된 화면을 카드로만 붙인다 — 바로 이동하지 않는다.
   */
  z.object({
    type: z.literal('showDetails'),
    destination: cashbookDestinationSchema,
    /** 내역을 읽고 답했으면 그 내역 목록(답 아래에 목록 카드로 붙인다) */
    list: assistantEntryListSchema.optional(),
  }),
  /** 짝꿍에게 콕 찌르기(가계부 입력 요청)를 보낸다. 확인 카드로 보여 주고, 사용자가 눌러야 보낸다 */
  z.object({
    type: z.literal('nudge'),
    message: z.string().trim().min(1).max(ASSISTANT_NUDGE_MESSAGE_MAX),
  }),
  z.object({
    type: z.literal('entries'),
    entries: z.array(actionEntrySchema).max(ASSISTANT_ENTRIES_MAX),
    /** 파일에서 읽었으면 그 종류, 직접 쓴 내역이면 null */
    fileKind: z.enum(SOURCE_KINDS).nullable(),
    failedCount: z.number().int().min(0),
    totalCount: z.number().int().min(0),
    /** 나눌 영수증을 함께 보냈고 품목을 읽었을 때 — 어느 내역에 쓸지는 화면이 정한다 */
    receipt: z
      .object({
        items: z
          .array(
            z.object({
              name: z.string().max(200),
              amount: z.number().int().positive(),
              category: z.string().max(200),
            })
          )
          .max(100),
        receiptTotal: z.number().nullable(),
        /** 가계부 통화가 아닌 영수증이면 그 통화(금액은 비율로만 쓴다) */
        foreignCurrency: z.string().max(3).optional(),
      })
      .optional()
      // 영수증이 어긋나도 내역까지 버리지 않는다
      .catch(undefined),
    /** 나눌 영수증을 함께 보냈을 때만: 읽었는지, 품목이 없었는지, 실패했는지 */
    receiptStatus: z.enum(['read', 'empty', 'failed']).optional().catch(undefined),
  }),
  z.object({
    type: z.literal('addCategory'),
    name: categoryName,
    subGroup: subGroupEnum,
    parentName: categoryName.nullable(),
    icon: iconEnum.nullable(),
    description: z.string().trim().max(140),
    examples: z.array(z.string().trim().min(1).max(20)).max(8),
  }),
  z
    .object({
      type: z.literal('updateCategory'),
      /** 수정할 카테고리의 지금 이름 */
      target: categoryName,
      /** 같은 이름이 여러 구분에 있을 때의 구분 */
      targetSubGroup: subGroupEnum.nullable(),
      name: categoryName.nullable(),
      description: z.string().trim().max(140).nullable(),
      icon: iconEnum.nullable(),
      examples: z.array(z.string().trim().min(1).max(20)).max(8).nullable(),
      /** 옮길 구분. 예: "적금을 저축으로 바꿔줘" → saving */
      subGroup: subGroupEnum.nullable(),
    })
    .refine(
      (v) =>
        v.name !== null ||
        v.description !== null ||
        v.icon !== null ||
        v.examples !== null ||
        v.subGroup !== null,
      { message: 'nothing to update' }
    ),
  z.object({
    type: z.literal('updateAiSettings'),
    changes: z.array(assistantAiSettingChangeSchema).min(1).max(10),
  }),
  z.object({
    type: z.literal('setBudget'),
    category: categoryName,
    categorySubGroup: subGroupEnum.nullable(),
    amount: z.object({
      kind: z.enum(['monthly', 'annual']),
      /** 커플 통화의 최소 단위 정수 */
      value: z.number().int().min(0).max(ASSISTANT_BUDGET_MAX),
    }),
  }),
  z.object({
    type: z.literal('nextBudget'),
    /** 방금 물어본 카테고리를 건너뛸 때 그 이름 */
    skipCategory: categoryName.nullable(),
  }),
  /** 조건에 맞는 내역을 찾아 고친다(changes) 또는 지운다. 찾은 내역은 확인 카드로 보여 준다 */
  z.discriminatedUnion('operation', [
    z.object({
      type: z.literal('editEntries'),
      operation: z.literal('update'),
      filter: entryEditFilterSchema,
      changes: entryEditChangesSchema,
    }),
    z.object({
      type: z.literal('editEntries'),
      operation: z.literal('delete'),
      filter: entryEditFilterSchema,
    }),
  ]),
  z.object({
    type: z.literal('deleteCategory'),
    target: categoryName,
    targetSubGroup: subGroupEnum.nullable(),
  }),
  z.object({
    type: z.literal('deleteBudget'),
    category: categoryName,
    categorySubGroup: subGroupEnum.nullable(),
  }),
  /**
   * 고정 지출·정기 수입의 정기 발생을 정하거나(set) 끈다(remove). 확인 카드로 보여 준다.
   * set인데 카테고리가 없으면 같은 카드에서 새로 만든다(newCategoryGroup 쪽의 고정 지출/정기 수입).
   */
  z.discriminatedUnion('operation', [
    z.object({
      type: z.literal('setRecurrence'),
      operation: z.literal('set'),
      target: categoryName,
      targetSubGroup: subGroupEnum.nullable(),
      /** 카테고리가 없어 새로 만들 때의 수입/지출. 모르면 null(지출) */
      newCategoryGroup: z.enum(['income', 'expense']).nullable(),
      /** 새로 만들 때의 아이콘 */
      icon: iconEnum.nullable(),
      changes: recurrenceChangesSchema,
    }),
    z.object({
      type: z.literal('setRecurrence'),
      operation: z.literal('remove'),
      target: categoryName,
      targetSubGroup: subGroupEnum.nullable(),
    }),
  ]),
  /**
   * 앞으로의 돈 — 한 번뿐인 계획(수입·지출)을 넣거나(add) 고치거나(update) 지운다(remove).
   * 확인 카드에 반영 전/후를 보여 주고, 사용자가 눌러야 저장한다(docs/pages/inner/cashbook-forecast.md 「말랑이」).
   */
  z.discriminatedUnion('operation', [
    z.object({
      type: z.literal('setPlan'),
      operation: z.literal('add'),
      plan: z.object({
        name: planName,
        type: z.enum(['income', 'expense']),
        amount: z.number().int().positive().max(ASSISTANT_BUDGET_MAX),
        date: isoDate,
        /** 모르면 null — 앱이 그 구분의 첫 카테고리를 쓴다 */
        category: categoryName.nullable(),
      }),
    }),
    z.object({
      type: z.literal('setPlan'),
      operation: z.literal('update'),
      target: planTargetSchema,
      changes: planChangesSchema,
    }),
    z.object({
      type: z.literal('setPlan'),
      operation: z.literal('remove'),
      target: planTargetSchema,
    }),
  ]),
  /** 지금 잔액(커플 합계, 최소 단위)을 오늘 기준으로 맞춘다. 확인 카드로 보여 준다 */
  z.object({
    type: z.literal('setBalance'),
    amount: z
      .number()
      .int()
      .min(0)
      .max(ASSISTANT_BUDGET_MAX * 100),
  }),
  /** 카드·계좌 내역을 올리는 방법 안내. 내용은 앱이 정한다(인자 없음) */
  z.object({ type: z.literal('showAttachGuide') }),
]);

export type AssistantAction = z.infer<typeof assistantActionSchema>;

// ── 응답 스트림 (한 줄에 JSON 하나) ──

export type AssistantStreamEvent =
  /** 말랑이의 말(이어 붙인다) */
  | { type: 'text'; delta: string }
  /** 모델이 고른 동작. 브라우저가 `assistantActionSchema`로 검증한다 */
  | { type: 'action'; action: unknown }
  /** 첨부를 읽는 중: 전체 `total`장(쪽) 중 `done`장을 마쳤다. 결과(`action`)보다 먼저 온다 */
  | { type: 'progress'; done: number; total: number }
  /** 요청 검사에 걸려 처리하지 않았다 */
  | { type: 'refusal' }
  /** 처리 중 오류 */
  | { type: 'error' }
  | { type: 'done' };

export const ASSISTANT_STREAM_CONTENT_TYPE = 'application/x-ndjson';
