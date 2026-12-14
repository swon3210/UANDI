import dayjs from 'dayjs';
import { Timestamp } from 'firebase/firestore';
import { z } from 'zod';
import type { NewCashbookEntry } from '@/types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 메모 최대 길이. AI 파싱·대화로 들어오는 값이 문서를 부풀리지 않게 한다. */
export const ENTRY_DESCRIPTION_MAX = 200;
/** 카테고리 이름 최대 길이 (AI 파싱 입력 정리 기준과 같다) */
export const ENTRY_CATEGORY_MAX = 60;

/**
 * 저장 전 단계의 내역 1건. 날짜는 사용자 기기 기준 `YYYY-MM-DD` 문자열이다.
 *
 * 수동 입력 폼, AI 파싱 미리보기, 말랑이 대화가 모두 이 모양으로 내역을 다루고,
 * 저장 직전에 `toNewEntry`로 Firestore 형태(Timestamp + 작성자)로 바꾼다.
 * 폼은 문구가 달린 자체 스키마로 먼저 검증하고, 사람이 검토하지 않은 값(모델 출력)은
 * 이 스키마를 통과해야 저장한다.
 */
export const entryDraftSchema = z.object({
  type: z.enum(['income', 'expense']),
  /** 커플 통화의 최소 단위 정수 */
  amount: z.number().int().positive(),
  category: z.string().trim().min(1).max(ENTRY_CATEGORY_MAX),
  description: z.string().trim().max(ENTRY_DESCRIPTION_MAX),
  date: z
    .string()
    .regex(DATE_RE)
    .refine((value) => dayjs(value).isValid()),
  /**
   * AI가 고른 카테고리를 그대로 저장할 때만 있다(사용자가 바꿨으면 없다).
   * 과거 내역 힌트가 AI의 분류를 다시 배우지 않게 한다(docs/pages/05-ai-features.md).
   */
  categorySource: z.enum(['ai', 'hint']).optional(),
  /** 영수증으로 나눠서 추가하는 조각이면 그 묶음(docs/pages/inner/cashbook-split.md 「3단계」) */
  splitGroup: z
    .object({ id: z.string().min(1).max(64), total: z.number().int().positive() })
    .optional(),
});

export type EntryDraft = z.infer<typeof entryDraftSchema>;

/** 내역 초안을 저장 형태로 바꾼다. 날짜는 기기 로컬 자정의 Timestamp가 된다. */
export function toNewEntry(draft: EntryDraft, createdBy: string): NewCashbookEntry {
  return {
    type: draft.type,
    amount: draft.amount,
    category: draft.category,
    description: draft.description,
    date: Timestamp.fromDate(dayjs(draft.date).toDate()),
    createdBy,
    ...(draft.categorySource ? { categorySource: draft.categorySource } : {}),
    ...(draft.splitGroup ? { splitGroup: draft.splitGroup } : {}),
  };
}
