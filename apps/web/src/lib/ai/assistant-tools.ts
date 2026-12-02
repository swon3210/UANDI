import { toMinorUnits, type CurrencyCode } from '@uandi/cashbook-core';
import { zodResponsesFunction } from 'openai/helpers/zod';
import { z } from 'zod';
import { cashbookDestinationSchema } from '@/lib/cashbook-routes';
import {
  assistantActionSchema,
  CATEGORY_SUB_GROUPS,
  type AssistantAction,
} from '@/lib/assistant/protocol';
import { CATEGORY_ICON_KEYS } from './parse-entries-core';

/**
 * 말랑이가 부를 수 있는 도구(서버 전용).
 *
 * 도구는 모두 "종결 동작"이다 — 결과를 모델에 다시 넣지 않고, 브라우저가 실행하거나 확인 카드로 보여 준다.
 * 그래서 파일·내역의 글자가 다음 모델 호출의 지시로 쓰일 길이 없다.
 *
 * Structured Outputs(strict)는 선택 필드를 허용하지 않으므로 쓰지 않는 인자는 null로 받는다.
 * 모델이 준 인자는 `toAssistantAction`이 앱의 형태로 바꾸고 `assistantActionSchema`로 검증한다.
 */

const subGroupEnum = z.enum(CATEGORY_SUB_GROUPS);
const iconEnum = z.enum(CATEGORY_ICON_KEYS);

const navigateArgs = z.object({
  page: z.enum([
    'dashboard',
    'history',
    'analysis',
    'cashflow',
    'annualPlan',
    'planWizard',
    'planItems',
    'planBulkEdit',
    'categories',
    'orphanCategories',
    'settings',
    'notifications',
    'import',
    'aiSettings',
  ]),
  period: z.enum(['monthly', 'yearly']).nullable(),
  month: z.string().nullable(),
  year: z.number().int().nullable(),
  group: z.enum(['all', 'expense', 'income']).nullable(),
  subGroup: z.enum(['all', 'fixed', 'variable']).nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  category: z.string().nullable(),
  categories: z.array(z.string()).nullable(),
  compare: z.string().nullable(),
});

const recordEntriesArgs = z.object({ text: z.string() });

const categoryAddArgs = z.object({
  name: z.string(),
  subGroup: subGroupEnum,
  parentName: z.string().nullable(),
  icon: iconEnum.nullable(),
  description: z.string().nullable(),
  examples: z.array(z.string()).nullable(),
});

const categoryUpdateArgs = z.object({
  target: z.string(),
  targetSubGroup: subGroupEnum.nullable(),
  newName: z.string().nullable(),
  description: z.string().nullable(),
  icon: iconEnum.nullable(),
  examples: z.array(z.string()).nullable(),
});

const aiSettingsArgs = z.object({
  changes: z.array(
    z.object({
      kind: z.enum([
        'addCategoryRule',
        'removeCategoryRule',
        'addTransferKeyword',
        'removeTransferKeyword',
        'excludeCategory',
        'includeCategory',
        'setOption',
      ]),
      match: z.string().nullable(),
      category: z.string().nullable(),
      keyword: z.string().nullable(),
      section: z.enum(['analyzeSpending', 'cashflowPrediction', 'parseEntries']).nullable(),
      field: z.enum(['enabled', 'tone', 'focus', 'length', 'stance']).nullable(),
      value: z.string().nullable(),
    })
  ),
});

const budgetArgs = z.object({
  category: z.string(),
  categorySubGroup: subGroupEnum.nullable(),
  amountKind: z.enum(['monthly', 'annual']),
  amount: z.number(),
});

const nextBudgetArgs = z.object({ skipCategory: z.string().nullable() });

export const ASSISTANT_TOOLS = [
  zodResponsesFunction({
    name: 'record_entries',
    description:
      '사용자가 쓴 돈·번 돈을 가계부에 적는다. text에는 적을 내역을 한 줄에 하나씩, 사용자가 말한 금액·날짜·내용을 빠짐없이 옮겨 적는다(대화에서 나눠 말했으면 합쳐서). 금액을 모르면 부르지 말고 되묻는다.',
    parameters: recordEntriesArgs,
  }),
  zodResponsesFunction({
    name: 'navigate',
    description: `가계부 화면으로 이동한다. page별로 쓰는 인자만 채우고 나머지는 null.
- dashboard(대시보드): period, month(YYYY-MM, 월간) 또는 year(연간), group, subGroup
- history(내역 목록): month(YYYY-MM) 또는 startDate+endDate(YYYY-MM-DD, 함께), group(expense|income), category(카테고리 이름 하나)
- analysis(카테고리 AI 분석): group(expense|income, 필수), subGroup, month, categories(이름 목록), compare("median"=평소와 비교 또는 YYYY-MM=그 달과 비교)
- planItems(예산 항목): group(expense|income, 필수)
- cashflow(현금흐름·예상 금액), annualPlan(경제 목표), planWizard(목표 세우기), planBulkEdit(예산 일괄 수정), categories(카테고리 관리), orphanCategories(미분류 내역), settings(가계부 설정), notifications(알림 설정), import(지난 내역 가져오기), aiSettings(AI 설정): 인자 없음`,
    parameters: navigateArgs,
  }),
  zodResponsesFunction({
    name: 'propose_category_add',
    description:
      '새 카테고리 추가를 제안한다(사용자가 확인 카드에서 눌러야 추가된다). subGroup: regular_income=정기 수입, irregular_income=비정기 수입, fixed_expense=고정 지출, variable_common=변동 지출(공통), variable_personal=변동 지출(각자). 사용자가 구분을 말하지 않았으면 지출은 variable_common, 수입은 irregular_income. 하위 카테고리면 parentName에 부모 이름. icon은 어울리는 것을 고르고 없으면 null.',
    parameters: categoryAddArgs,
  }),
  zodResponsesFunction({
    name: 'propose_category_update',
    description:
      '있는 카테고리의 이름·설명·아이콘·예시 수정을 제안한다. target은 카테고리 목록에 있는 지금 이름 그대로. 같은 이름이 여러 구분에 있으면 targetSubGroup으로 고른다. 바꾸지 않는 항목은 null.',
    parameters: categoryUpdateArgs,
  }),
  zodResponsesFunction({
    name: 'propose_ai_settings',
    description: `AI 설정(프롬프트 맞춤 설정) 변경을 제안한다. changes의 kind별 인자(나머지는 null):
- addCategoryRule / removeCategoryRule: match(내역에 포함된 글자), category(카테고리 이름) — "스타벅스는 식비로 분류해줘"
- addTransferKeyword / removeTransferKeyword: keyword — 이 글자가 있는 계좌 거래를 송금으로 표시
- excludeCategory / includeCategory: category — 현금흐름 예측에서 빼거나 다시 넣을 카테고리
- setOption: section, field, value
  · analyzeSpending(지출 분석): enabled(true|false), tone(friendly|concise|strict), focus(saving|investment|balanced), length(short|normal|detailed)
  · cashflowPrediction(현금흐름 예측): enabled(true|false), stance(conservative|standard|aggressive)
  · parseEntries(내역 파싱): enabled(true|false)`,
    parameters: aiSettingsArgs,
  }),
  zodResponsesFunction({
    name: 'propose_budget',
    description:
      '카테고리 하나의 올해 예산을 제안한다. category는 목록에 있는 이름 그대로(직전에 물어본 카테고리에 금액만 답했으면 그 카테고리). amountKind: monthly=한 달 금액, annual=1년 총액. amount는 통화의 기본 단위 숫자(원화면 원, "50만원"은 500000).',
    parameters: budgetArgs,
  }),
  zodResponsesFunction({
    name: 'next_budget',
    description:
      '예산을 하나씩 정하는 흐름을 시작하거나 다음 카테고리로 넘어간다 — 앱이 아직 예산이 없는 카테고리를 골라 사용자에게 묻는다. 사용자가 방금 물어본 카테고리를 건너뛰고 싶어 하면 skipCategory에 그 이름, 아니면 null.',
    parameters: nextBudgetArgs,
  }),
];

/** null인 값과 빈 문자열을 뺀 객체 */
function compact<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== null && v !== '')
  ) as Partial<T>;
}

/** 이동 인자 → 이동 대상. 그 페이지가 받는 인자만 남긴다. 형식이 틀리면 null. */
function toDestination(args: z.infer<typeof navigateArgs>) {
  const picked = (() => {
    switch (args.page) {
      case 'dashboard':
        return compact({
          period: args.period,
          month: args.month,
          year: args.year,
          group: args.group,
          subGroup: args.subGroup,
        });
      case 'history':
        return compact({
          month: args.month,
          startDate: args.startDate,
          endDate: args.endDate,
          type: args.group === 'all' ? null : args.group,
          category: args.category,
        });
      case 'analysis':
        return compact({
          group: args.group,
          subGroup: args.subGroup,
          month: args.month,
          categories: args.categories && args.categories.length > 0 ? args.categories : null,
          compare: args.compare,
        });
      case 'planItems':
        return compact({ group: args.group });
      default:
        return {};
    }
  })();
  const parsed = cashbookDestinationSchema.safeParse({ page: args.page, ...picked });
  return parsed.success ? parsed.data : null;
}

export type AssistantToolResult =
  /** 브라우저에 그대로 보낼 동작 */
  | { kind: 'action'; action: AssistantAction }
  /** 내역 파싱이 필요하다 — 호출 측이 `runParseEntries`를 돌려 entries 동작으로 만든다 */
  | { kind: 'parseEntries'; text: string }
  /** 모르는 도구이거나 인자가 틀렸다 */
  | { kind: 'invalid' };

/**
 * 모델의 도구 호출(이름 + JSON 인자)을 동작으로 바꾼다.
 * 인자는 도구 스키마 → 앱 스키마(`assistantActionSchema`) 순으로 두 번 검증한다.
 */
export function toAssistantAction(
  name: string,
  rawArguments: string,
  currency: CurrencyCode
): AssistantToolResult {
  let json: unknown;
  try {
    json = JSON.parse(rawArguments);
  } catch {
    return { kind: 'invalid' };
  }

  const candidate = ((): unknown => {
    switch (name) {
      case 'record_entries': {
        const args = recordEntriesArgs.safeParse(json);
        return args.success ? { parseText: args.data.text } : null;
      }
      case 'navigate': {
        const args = navigateArgs.safeParse(json);
        const destination = args.success ? toDestination(args.data) : null;
        return destination ? { type: 'navigate', destination } : null;
      }
      case 'propose_category_add': {
        const args = categoryAddArgs.safeParse(json);
        if (!args.success) return null;
        return {
          type: 'addCategory',
          name: args.data.name,
          subGroup: args.data.subGroup,
          parentName: args.data.parentName?.trim() || null,
          icon: args.data.icon,
          description: args.data.description ?? '',
          examples: args.data.examples ?? [],
        };
      }
      case 'propose_category_update': {
        const args = categoryUpdateArgs.safeParse(json);
        if (!args.success) return null;
        return {
          type: 'updateCategory',
          target: args.data.target,
          targetSubGroup: args.data.targetSubGroup,
          name: args.data.newName?.trim() || null,
          description: args.data.description,
          icon: args.data.icon,
          examples: args.data.examples,
        };
      }
      case 'propose_ai_settings': {
        const args = aiSettingsArgs.safeParse(json);
        if (!args.success) return null;
        return { type: 'updateAiSettings', changes: args.data.changes.map((c) => compact(c)) };
      }
      case 'propose_budget': {
        const args = budgetArgs.safeParse(json);
        if (!args.success) return null;
        return {
          type: 'setBudget',
          category: args.data.category,
          categorySubGroup: args.data.categorySubGroup,
          amount: {
            kind: args.data.amountKind,
            value: toMinorUnits(args.data.amount, currency),
          },
        };
      }
      case 'next_budget': {
        const args = nextBudgetArgs.safeParse(json);
        if (!args.success) return null;
        return { type: 'nextBudget', skipCategory: args.data.skipCategory?.trim() || null };
      }
      default:
        return null;
    }
  })();

  if (candidate === null) return { kind: 'invalid' };
  if (typeof candidate === 'object' && 'parseText' in candidate) {
    return { kind: 'parseEntries', text: String(candidate.parseText) };
  }
  const action = assistantActionSchema.safeParse(candidate);
  return action.success ? { kind: 'action', action: action.data } : { kind: 'invalid' };
}
