import { toMinorUnits, type CurrencyCode } from '@uandi/cashbook-core';
import { zodResponsesFunction } from 'openai/helpers/zod';
import { z } from 'zod';
import { cashbookDestinationSchema } from '@/lib/cashbook-routes';
import {
  ASSISTANT_NUDGE_MESSAGE_MAX,
  assistantActionSchema,
  CATEGORY_SUB_GROUPS,
  type AssistantAction,
} from '@/lib/assistant/protocol';
import {
  readBudgetArgs,
  readEntriesArgs,
  readForecastArgs,
  readRecurringArgs,
  readTotalsArgs,
} from './assistant-data-core';
import { CATEGORY_ICON_KEYS } from './parse-entries-core';

/**
 * 말랑이가 부를 수 있는 도구(서버 전용).
 *
 * `ASSISTANT_TOOLS`는 모두 "종결 동작"이다 — 결과를 모델에 다시 넣지 않고, 브라우저가 실행하거나 확인 카드로 보여 준다.
 * 그래서 파일의 글자가 다음 모델 호출의 지시로 쓰일 길이 없다.
 *
 * `ASSISTANT_READ_TOOLS`만 예외로 서버가 이 커플의 데이터를 읽어 결과를 모델에 다시 넣는다(질문에 답하려고).
 * 읽기 결과로는 아무것도 바꾸지 않으며, 바꾸는 동작은 여전히 확인 카드를 거친다.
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
  newSubGroup: subGroupEnum.nullable(),
});

const aiSettingsArgs = z.object({
  changes: z.array(
    z.object({
      kind: z.enum([
        'addCategoryRule',
        'removeCategoryRule',
        'addTransferKeyword',
        'removeTransferKeyword',
        'setOption',
      ]),
      match: z.string().nullable(),
      category: z.string().nullable(),
      keyword: z.string().nullable(),
      section: z.enum(['analyzeSpending']).nullable(),
      field: z.enum(['enabled', 'tone', 'focus', 'length']).nullable(),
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

const entryEditArgs = z.object({
  operation: z.enum(['update', 'delete']),
  // 찾을 조건
  month: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  entryType: z.enum(['income', 'expense']).nullable(),
  category: z.string().nullable(),
  keyword: z.string().nullable(),
  amount: z.number().nullable(),
  // 바꿀 값(update)
  newType: z.enum(['income', 'expense']).nullable(),
  newCategory: z.string().nullable(),
  newCategorySubGroup: subGroupEnum.nullable(),
  newAmount: z.number().nullable(),
  newDate: z.string().nullable(),
  newDescription: z.string().nullable(),
});

const categoryDeleteArgs = z.object({
  target: z.string(),
  targetSubGroup: subGroupEnum.nullable(),
});

const budgetDeleteArgs = z.object({
  category: z.string(),
  categorySubGroup: subGroupEnum.nullable(),
});

const recurrenceArgs = z.object({
  operation: z.enum(['set', 'remove']),
  category: z.string(),
  categorySubGroup: subGroupEnum.nullable(),
  // 카테고리가 없어 새로 만들 때
  newCategoryGroup: z.enum(['income', 'expense']).nullable(),
  icon: iconEnum.nullable(),
  // 정기 발생(set일 때만, 말하지 않은 값은 null)
  dayOfMonth: z.number().nullable(),
  week: z.number().nullable(),
  weekday: z.number().nullable(),
  intervalMonths: z.number().nullable(),
  anchorMonth: z.string().nullable(),
  expectedAmount: z.number().nullable(),
  leadDays: z.number().nullable(),
  autoRecord: z.boolean().nullable(),
  payer: z.enum(['me', 'partner']).nullable(),
});

const planArgs = z.object({
  operation: z.enum(['add', 'update', 'remove']),
  /** add: 새 계획 이름 / update·remove: 찾을 계획 이름 */
  name: z.string(),
  /** update·remove: 찾을 계획의 날짜(말했을 때만) */
  targetDate: z.string().nullable(),
  planType: z.enum(['income', 'expense']).nullable(),
  amount: z.number().nullable(),
  date: z.string().nullable(),
  category: z.string().nullable(),
  /** update: 새 이름 */
  newName: z.string().nullable(),
});

const balanceArgs = z.object({ amount: z.number() });

const attachGuideArgs = z.object({});

const nudgeArgs = z.object({
  message: z.string().min(1).max(ASSISTANT_NUDGE_MESSAGE_MAX),
});

/**
 * 데이터 읽기 도구 — 서버가 실행해 결과를 모델에 돌려준다(`assistant-data.ts`).
 * 금액 인자는 통화의 기본 단위 숫자, 결과 금액은 서식이 입혀진 문자열이다.
 */
export const ASSISTANT_READ_TOOLS = [
  zodResponsesFunction({
    name: 'read_budget',
    description:
      '이 커플의 예산을 읽는다: 그 달(month, YYYY-MM — 말하지 않았으면 null=이번 달)의 카테고리별 예산·쓴 돈·남은 돈. category(목록의 이름 그대로)를 주면 그 카테고리만, null이면 예산을 정한 카테고리 전부와 지출 예산·지출 합계(저축·투자는 빼고 savingBudgetTotal·savingTotal로 따로). "식비 예산 얼마야?", "이번 달 예산 얼마 남았어?"',
    parameters: readBudgetArgs,
  }),
  zodResponsesFunction({
    name: 'read_totals',
    description:
      '이 커플의 기간 합계를 읽는다: 건수와 지출·수입 합계. 저축·투자는 지출에서 빼고 모은 돈(savingTotal)으로 따로 준다. 기간은 month(YYYY-MM) 또는 startDate+endDate(YYYY-MM-DD, 함께, 최대 1년), 둘 다 null이면 이번 달. entryType(expense|income), category(목록의 이름 그대로)는 말했을 때만. author: 누가 적은 것만 셀지 — me=말하는 사람, partner=같은 커플의 상대(짝꿍·상대방·남편·아내 등), 말하지 않았으면 null. groupBy: category=카테고리별, month=달별 묶음(비교·추이를 물을 때), 아니면 null. 기간이 1일~말일로 끝난 달 2개 이상이면 월평균(expenseMonthlyAverage, 카테고리별 monthlyAverage)도 준다. "이번 달 식비 얼마 썼어?", "올해 달마다 지출 얼마야?"',
    parameters: readTotalsArgs,
  }),
  zodResponsesFunction({
    name: 'read_entries',
    description:
      '이 커플의 내역을 최신순으로 읽는다. 기간은 month 또는 startDate+endDate, 둘 다 null이면 최근 90일. entryType, category(목록의 이름 그대로), keyword(내용에 든 가맹점·메모 글자), amount(통화 기본 단위 숫자)는 말했을 때만. author: 누가 적은 것만 볼지 — me=말하는 사람, partner=같은 커플의 상대(짝꿍·상대방·남편·아내 등), 말하지 않았으면 null. 내역마다 author가 붙어 온다. limit은 보여 줄 건수(기본 10, 최대 20). 결과에는 조건에 맞은 내역 전부의 합계(expenseTotal·incomeTotal, 저축·투자는 savingTotal)도 온다. "최근에 얼마 기록됐어?", "지난주 택시 내역 알려줘", "상대방이 최근에 올린 내역 알려줘"',
    parameters: readEntriesArgs,
  }),
  zodResponsesFunction({
    name: 'read_recurring',
    description:
      '이 커플이 켜 둔 고정 지출·정기 수입(정기 발생)을 읽는다: 주기, 예상 금액, 다음 발생일, 이번 달에 남은 발생과 예상 합계, 다음 달 발생과 예상 합계(nextMonth). group(expense|income)은 한쪽만 물었을 때만. "고정 지출 뭐 있어?", "이번 달 남은 고정 지출 얼마야?", "월급 언제 들어와?", "다음 달에 돈 얼마나 나가?"',
    parameters: readRecurringArgs,
  }),
  zodResponsesFunction({
    name: 'read_forecast',
    description:
      '앞으로의 돈(현금흐름 예상)을 읽는다: 오늘부터 1년 동안 정기 발생·계획·변동 지출 예산을 반영한 일별 잔액에서 오늘 잔액, 3개월 뒤 잔액(더 뒤를 물으면 그날), 그때까지 가장 빠듯한 날(최저점), 달별 들어올·나갈 돈과 월말 잔액, 다가오는 돈. 특정 날의 잔액을 물으면 date(YYYY-MM-DD), 어느 달 말을 물으면 month(YYYY-MM), 아니면 둘 다 null. mode가 change면 실제 잔액을 입력한 적이 없어 금액이 "오늘부터 늘고 준 양"이다 — 그렇게 말하고 지금 잔액을 알려 주면 그 금액부터 계산해 준다고 덧붙인다. balanceStale이면 실제 잔액을 다시 입력해 보라고 권한다. "3월 말에 얼마 남아?", "돈 모자라는 날 있어?", "다음 달 말 잔액 얼마야?", "앞으로 돈 괜찮아?"',
    parameters: readForecastArgs,
  }),
];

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
- cashflow(현금흐름·예상 금액), annualPlan(예산 — 예전 이름 '경제 목표'), planWizard(예산 세우기), planBulkEdit(예산 일괄 수정), categories(카테고리 관리), orphanCategories(미분류 내역), settings(가계부 설정), notifications(알림 설정), import(지난 내역 가져오기 — 지난 카드·통장 내역을 한꺼번에 가져오고 싶다·가져와 달라고 할 때), aiSettings(AI 설정): 인자 없음`,
    parameters: navigateArgs,
  }),
  zodResponsesFunction({
    name: 'propose_category_add',
    description:
      '새 카테고리 추가를 제안한다(사용자가 확인 카드에서 눌러야 추가된다). 사용자가 카테고리를 만들거나 추가해 달라고 분명히 말했을 때만 쓴다 — 쓴 돈·번 돈을 말한 것이면 맞는 카테고리가 없어 보여도 record_entries다. subGroup: regular_income=정기 수입, irregular_income=비정기 수입, fixed_expense=고정 지출, variable_common=변동 지출(공통), variable_personal=변동 지출(개인), saving=저축·투자(적금·예금·주식처럼 내 자산으로 남는 돈). 사용자가 구분을 말하지 않았으면 지출은 variable_common, 수입은 irregular_income. 하위 카테고리면 parentName에 부모 이름. icon은 어울리는 것을 고르고 없으면 null.',
    parameters: categoryAddArgs,
  }),
  zodResponsesFunction({
    name: 'propose_category_update',
    description:
      '있는 카테고리의 이름·설명·아이콘·예시·구분 수정을 제안한다. target은 카테고리 목록에 있는 지금 이름 그대로. 같은 이름이 여러 구분에 있으면 targetSubGroup(지금 구분)으로 고른다. newSubGroup은 옮길 구분이고 값의 뜻은 propose_category_add의 subGroup과 같다 — "적금을 저축으로 바꿔줘", "보험을 고정 지출로 옮겨줘", "청약은 지출에서 빼줘"(→saving)처럼 구분을 말하면 newName이 아니라 newSubGroup에 넣는다. 바꾸지 않는 항목은 null.',
    parameters: categoryUpdateArgs,
  }),
  zodResponsesFunction({
    name: 'propose_ai_settings',
    description: `AI 설정(프롬프트 맞춤 설정) 변경을 제안한다. changes의 kind별 인자(나머지는 null):
- addCategoryRule / removeCategoryRule: match(내역에 포함된 글자), category(카테고리 이름) — "스타벅스는 식비로 분류해줘". 앞으로 분류할 약속이다 — 이미 적힌 내역의 카테고리를 바꿔 달라는 말("스타벅스 내역 식비로 바꿔줘")은 propose_entry_edit
- addTransferKeyword / removeTransferKeyword: keyword — 이 글자가 있는 계좌 거래를 송금으로 표시
- setOption: section, field, value
  · analyzeSpending(지출 분석): enabled(true|false), tone(friendly|concise|strict), focus(saving|investment|balanced), length(short|normal|detailed)
분류 규칙·송금 키워드는 켜기 스위치 없이 늘 적용된다(따로 켤 필요 없음).`,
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
  zodResponsesFunction({
    name: 'propose_entry_edit',
    description: `이미 적힌 내역을 고치거나(operation=update) 지우기(delete)를 제안한다. 너는 내역을 볼 수 없다 — 사용자가 말한 단서로 찾을 조건만 채우면 앱이 찾아 확인 카드로 보여 주고, 사용자가 골라서 눌러야 실행된다.
찾을 조건(모르면 null): month(YYYY-MM) 또는 startDate+endDate(YYYY-MM-DD, 함께), entryType(expense|income), category(지금 카테고리 이름 — 사용자가 카테고리 이름을 말했을 때만. "커피"→카페처럼 가맹점·메모 글자로 짐작해 넣지 않는다. 틀리면 지울 내역을 못 찾는다), keyword(내역 내용에 든 가맹점·메모 글자, 예: "유엠투엠"), amount(금액, 통화 기본 단위 숫자 — "20만원"은 200000). 사용자가 말한 단서는 빠짐없이 넣는다. 기간을 말하지 않았으면 기간은 null(앱이 최근 몇 달에서 찾는다).
바꿀 값(update일 때만, 바꾸지 않는 값은 null): newCategory(목록의 이름 그대로, 같은 이름이 여러 구분에 있으면 newCategorySubGroup), newAmount, newDate(YYYY-MM-DD), newDescription, newType. delete면 바꿀 값은 모두 null.`,
    parameters: entryEditArgs,
  }),
  zodResponsesFunction({
    name: 'propose_category_delete',
    description:
      '카테고리 삭제를 제안한다(사용자가 확인 카드에서 눌러야 지워진다). 사용자가 카테고리를 지워 달라고 분명히 말했을 때만 쓴다. target은 목록에 있는 지금 이름 그대로, 같은 이름이 여러 구분에 있으면 targetSubGroup으로 고른다. 하위 카테고리가 있으면 함께 지워지고, 그 카테고리로 적힌 내역은 그대로 남는다(앱이 카드에 알려 준다).',
    parameters: categoryDeleteArgs,
  }),
  zodResponsesFunction({
    name: 'propose_budget_delete',
    description:
      '카테고리 하나의 올해 예산을 없애는 것을 제안한다("식비 예산 지워줘", "예산 없애줘"). 금액을 바꾸는 것은 propose_budget이다. category는 목록에 있는 이름 그대로.',
    parameters: budgetDeleteArgs,
  }),
  zodResponsesFunction({
    name: 'propose_recurrence',
    description: `고정 지출·정기 수입의 정기 발생(매달 나가거나 들어오는 날짜·금액)을 등록·수정하거나(operation=set) 해제한다(remove). 앱이 확인 카드로 보여 주고, 사용자가 눌러야 저장된다. 정기 발생은 알림·현금흐름 예상·자동 기록에 쓰인다.
"월세 매달 25일 80만원 등록해줘", "넷플릭스 매달 15일 17000원 나가", "월급 25일에 들어와", "보험료 날짜 27일로 바꿔줘", "넷플릭스 고정 지출 해제해줘"가 이 도구다. 이미 낸 돈을 적는 말("이번 달 월세 냈어")은 record_entries다.
category는 목록의 이름 그대로(같은 이름이 여러 구분에 있으면 categorySubGroup). 목록에 없으면 사용자가 말한 이름을 짧게 넣는다 — 앱이 같은 카드에서 고정 지출(수입이면 정기 수입) 카테고리로 만든다. 그때 newCategoryGroup(expense|income)과 icon을 채운다. 목록에 있으면 둘 다 null.
set일 때(말하지 않은 값은 null — 앱이 지금 값이나 기본값을 쓴다): 발생일은 dayOfMonth(1~31) 또는 week(1~5, 마지막 주는 -1)+weekday(1=월~7=일) 중 하나. intervalMonths는 1(매월)·2(격월)·3(분기)·6(반기)·12(매년). anchorMonth(YYYY-MM)는 격월 이상에서 발생하는 달을 말했을 때만. expectedAmount는 예상 금액(통화 기본 단위 숫자, "80만원"은 800000). leadDays는 며칠 전에 알릴지(0~7, "당일"은 0). autoRecord는 발생일에 내역을 자동으로 적을지(사용자가 말했을 때만 true/false). payer는 자동 기록 내역의 작성자 — "내 돈"·"내가"는 me, "짝꿍·남편·아내가 내"는 partner, 말하지 않으면 null.
remove면 정기 발생 값은 모두 null.`,
    parameters: recurrenceArgs,
  }),
  zodResponsesFunction({
    name: 'propose_plan',
    description: `앞으로 한 번 들어오거나 나갈 돈(계획)을 현금흐름 예상에 넣거나(operation=add) 고치거나(update) 지운다(remove). 앱이 반영 전/후를 확인 카드로 보여 주고, 사용자가 눌러야 저장된다.
"3월 15일에 보너스 200만원 들어와", "다음 달 말에 이사비 300만원 나갈 거야", "보너스 계획 250만원으로 바꿔줘", "이사비 계획 지워줘"가 이 도구다. 이미 쓴 돈·번 돈은 record_entries, 매달·매년 반복되는 돈은 propose_recurrence다.
add: name(짧은 이름, 30자 이내), planType(income|expense — 들어오면 income), amount(통화 기본 단위 숫자, "200만원"은 2000000), date(YYYY-MM-DD — 연도를 말하지 않았으면 오늘 이후 가장 가까운 날), category(목록의 이름 그대로, 어울리는 게 없으면 null). targetDate·newName은 null.
update: name은 찾을 계획 이름, targetDate는 사용자가 그 계획의 날짜를 말했을 때만. 바꿀 값만 채운다 — newName, planType, amount, date, category. 나머지는 null.
remove: name, targetDate(말했을 때만). 나머지는 null.`,
    parameters: planArgs,
  }),
  zodResponsesFunction({
    name: 'propose_balance',
    description:
      '지금 통장 잔액(커플 합계)을 현금흐름 예상의 기준으로 맞춘다. 앱이 반영 전/후를 확인 카드로 보여 주고, 사용자가 눌러야 저장된다. amount는 통화 기본 단위 숫자("520만원"은 5200000). "지금 통장에 520만원 있어", "잔액 520만원으로 맞춰줘"',
    parameters: balanceArgs,
  }),
  zodResponsesFunction({
    name: 'propose_nudge',
    description:
      '같은 커플의 짝꿍(상대방·남편·아내 등)에게 "콕 찌르기"를 보내는 것을 제안한다(앱이 확인 카드를 띄우고, 사용자가 눌러야 짝꿍에게 알림이 간다). 짝꿍에게 무언가를 말해 달라·전해 달라·부탁해 달라·콕 찔러 달라고 할 때 쓴다("그저께 네일 받은 거 넣어달라고 짝꿍한테 말해줘", "남편 콕 찔러줘"). message는 짝꿍이 알림으로 받을 한 줄 — 사용자의 부탁을 짝꿍에게 직접 하는 말투로 짧게 옮긴다(예: "그저께 네일 받은 거 내역에 넣어줘"). 따로 할 말이 없으면 "가계부 입력 부탁해". 날짜는 사용자가 말한 그대로 둔다.',
    parameters: nudgeArgs,
  }),
  zodResponsesFunction({
    name: 'show_attach_guide',
    description:
      '카드·계좌 내역을 사진·PDF·결제 문자로 넘기는 방법을 앱이 안내하게 한다. 사용자가 내역을 어떻게 올리는지, 어떤 파일을 받는지(캡처·PDF·엑셀 등), 문자를 붙여넣어도 되는지 **물을 때만** 부른다("어떻게 올려?", "방법이 있어?", "엑셀도 돼?"). 지난 내역을 한꺼번에 가져오고 싶다·가져와 달라처럼 하겠다는 말에는 부르지 않는다 — 그때는 navigate의 import다. 대화 기록에 이미 보여 줬다고 적혀 있으면, 이번 메시지가 다시 묻는 말이 아닌 한 또 부르지 않는다. 방법을 글로 직접 설명하지 않는다 — 받는 형식과 절차는 앱이 정확히 보여 준다.',
    parameters: attachGuideArgs,
  }),
];

/** null인 값과 빈 문자열을 뺀 객체 */
function compact<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== null && v !== '')
  ) as Partial<T>;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const validMonth = (value: string | null) => (value && MONTH_RE.test(value) ? value : null);
const validDate = (value: string | null) =>
  value && DATE_RE.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
const validName = (value: string | null) => {
  const name = value?.trim() ?? '';
  return name.length > 0 && name.length <= 60 ? name : null;
};
const incomeOrExpense = (value: string | null) =>
  value === 'expense' || value === 'income' ? value : null;

/**
 * 이동 인자 → 이동 대상. 그 페이지가 받는 인자만 남긴다.
 *
 * 화면을 여는 일은 되돌리기 쉽고, 무엇을 열지는 카드에 그대로 보인다. 그래서 조건 하나의 형식이
 * 틀렸다고 이동 전체를 버리지 않고 **그 조건만** 뺀다(달 형식이 틀리면 이번 달 내역이 열린다).
 * 꼭 필요한 값이 없으면 한 단계 넓은 화면으로 보낸다. 어디로 갈 수 있는지는 끝에서
 * `cashbookDestinationSchema`가 다시 검증하므로, 목록에 없는 페이지나 임의 주소는 여전히 null이다.
 */
function toDestination(args: z.infer<typeof navigateArgs>) {
  const candidate = (() => {
    switch (args.page) {
      case 'dashboard':
        return {
          page: args.page,
          ...compact({
            period: args.period,
            month: validMonth(args.month),
            year: args.year !== null && args.year >= 2000 && args.year <= 2100 ? args.year : null,
            group: args.group,
            subGroup: args.subGroup,
          }),
        };
      case 'history': {
        const startDate = validDate(args.startDate);
        const endDate = validDate(args.endDate);
        // 범위는 시작·끝이 함께 있고 순서가 맞을 때만 쓴다
        const hasRange = startDate !== null && endDate !== null && startDate <= endDate;
        return {
          page: args.page,
          ...compact({
            month: validMonth(args.month),
            startDate: hasRange ? startDate : null,
            endDate: hasRange ? endDate : null,
            type: incomeOrExpense(args.group),
            category: validName(args.category),
          }),
        };
      }
      case 'analysis': {
        const categories = (args.categories ?? [])
          .map(validName)
          .filter((name): name is string => name !== null)
          .slice(0, 20);
        return {
          page: args.page,
          // 수입이라고 하지 않았으면 지출 분석으로 본다
          group: incomeOrExpense(args.group) ?? 'expense',
          ...compact({
            subGroup: args.subGroup,
            month: validMonth(args.month),
            categories: categories.length > 0 ? categories : null,
            compare: args.compare === 'median' ? 'median' : validMonth(args.compare),
          }),
        };
      }
      case 'planItems': {
        // 수입·지출을 가리지 않은 예산 질문은 둘을 함께 보여 주는 경제 목표 화면으로 보낸다
        const group = incomeOrExpense(args.group);
        return group ? { page: args.page, group } : { page: 'annualPlan' };
      }
      default:
        return { page: args.page };
    }
  })();
  const parsed = cashbookDestinationSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** 금액 인자 → 최소 단위 양의 정수. 0 이하·숫자가 아니면 null */
function positiveMinor(value: number | null, currency: CurrencyCode): number | null {
  if (value === null || !Number.isFinite(value) || value <= 0) return null;
  const minor = toMinorUnits(value, currency);
  return minor > 0 ? minor : null;
}

/**
 * 내역 수정·삭제 인자 → 동작.
 *
 * 찾을 조건은 화면 이동처럼 너그럽게 받는다 — 형식이 틀린 조건 하나는 빼고 찾는다. 결과는 확인 카드에
 * 그대로 보이고 사용자가 골라야 실행되므로, 조건이 하나 빠져 더 많이 찾아도 잘못 바뀌지 않는다.
 * 바꿀 값은 너그럽게 받지 않는다 — 틀린 값을 빼면 사용자가 말하지 않은 수정이 되므로 스키마가 거른다.
 */
function toEntryEditAction(args: z.infer<typeof entryEditArgs>, currency: CurrencyCode) {
  const startDate = validDate(args.startDate);
  const endDate = validDate(args.endDate);
  const hasRange = startDate !== null && endDate !== null && startDate <= endDate;
  const filter = {
    month: hasRange ? null : validMonth(args.month),
    startDate: hasRange ? startDate : null,
    endDate: hasRange ? endDate : null,
    type: args.entryType,
    category: validName(args.category),
    keyword: args.keyword?.trim().slice(0, 40) || null,
    amount: positiveMinor(args.amount, currency),
  };
  if (args.operation === 'delete') return { type: 'editEntries', operation: 'delete', filter };
  return {
    type: 'editEntries',
    operation: 'update',
    filter,
    changes: {
      type: args.newType,
      category: args.newCategory?.trim() || null,
      categorySubGroup: args.newCategorySubGroup,
      // 0 이하 금액은 null로 바꾸지 않고 그대로 넘겨 스키마가 거르게 한다
      amount: args.newAmount === null ? null : toMinorUnits(args.newAmount, currency),
      date: args.newDate,
      description: args.newDescription,
    },
  };
}

/** 정수가 아니거나 범위 밖이면 null로 둬 그 값만 빼고(말하지 않은 것으로) 나머지는 살린다 */
const intIn = (value: number | null, min: number, max: number) =>
  value !== null && Number.isInteger(value) && value >= min && value <= max ? value : null;

function toRecurrenceAction(args: z.infer<typeof recurrenceArgs>, currency: CurrencyCode) {
  const target = args.category.trim();
  if (args.operation === 'remove') {
    return {
      type: 'setRecurrence',
      operation: 'remove',
      target,
      targetSubGroup: args.categorySubGroup,
    };
  }
  const dayOfMonth = intIn(args.dayOfMonth, 1, 31);
  const week = args.week === -1 ? -1 : intIn(args.week, 1, 5);
  const weekday = intIn(args.weekday, 1, 7);
  return {
    type: 'setRecurrence',
    operation: 'set',
    target,
    targetSubGroup: args.categorySubGroup,
    newCategoryGroup: args.newCategoryGroup,
    icon: args.icon,
    changes: {
      dayOfMonth,
      // 날짜를 정했으면 주·요일은 버린다(둘 중 하나만)
      week: dayOfMonth === null ? week : null,
      weekday: dayOfMonth === null ? weekday : null,
      intervalMonths: [1, 2, 3, 6, 12].includes(args.intervalMonths ?? 0)
        ? args.intervalMonths
        : null,
      anchorMonth: validMonth(args.anchorMonth),
      // 음수 금액은 그대로 넘겨 스키마가 거르게 한다
      expectedAmount:
        args.expectedAmount === null ? null : toMinorUnits(args.expectedAmount, currency),
      leadDays: intIn(args.leadDays, 0, 7),
      autoRecord: args.autoRecord,
      payer: args.payer,
    },
  };
}

function toPlanAction(args: z.infer<typeof planArgs>, currency: CurrencyCode) {
  const name = args.name.trim();
  const target = { name, date: validDate(args.targetDate) };
  if (args.operation === 'remove') return { type: 'setPlan', operation: 'remove', target };
  // 금액·날짜는 너그럽게 받지 않는다 — 틀린 값은 그대로 넘겨 스키마가 거른다
  const amount = args.amount === null ? null : toMinorUnits(args.amount, currency);
  if (args.operation === 'add') {
    return {
      type: 'setPlan',
      operation: 'add',
      plan: {
        name,
        type: args.planType ?? 'expense',
        amount,
        date: args.date,
        category: validName(args.category),
      },
    };
  }
  return {
    type: 'setPlan',
    operation: 'update',
    target,
    changes: {
      name: args.newName?.trim() || null,
      type: args.planType,
      amount,
      date: args.date,
      category: validName(args.category),
    },
  };
}

export type AssistantToolResult =
  /** 브라우저에 그대로 보낼 동작 */
  | { kind: 'action'; action: AssistantAction }
  /** 내역 파싱이 필요하다 — 호출 측이 `runParseEntries`를 돌려 entries 동작으로 만든다 */
  | { kind: 'parseEntries'; text: string }
  /** 모르는 도구이거나 인자가 틀렸다. issues는 걸린 자리와 사유 코드(값은 담지 않는다) */
  | { kind: 'invalid'; issues: string[] };

/** 검증 실패를 "자리: 사유 코드"로 적는다. 로그에 남기려는 것이라 값은 담지 않는다. */
function describeIssues(error: z.ZodError): string[] {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.code}`);
}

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
    return { kind: 'invalid', issues: ['arguments: invalid_json'] };
  }

  const issues: string[] = [];
  /** 도구 스키마로 인자를 읽는다. 틀리면 사유를 적어 두고 null */
  const read = <T extends z.ZodType>(schema: T): z.infer<T> | null => {
    const parsed = schema.safeParse(json);
    if (!parsed.success) issues.push(...describeIssues(parsed.error));
    return parsed.success ? parsed.data : null;
  };

  const candidate = ((): unknown => {
    switch (name) {
      case 'record_entries': {
        const args = read(recordEntriesArgs);
        return args ? { parseText: args.text } : null;
      }
      case 'navigate': {
        const args = read(navigateArgs);
        if (!args) return null;
        const destination = toDestination(args);
        if (!destination) issues.push('destination: invalid');
        return destination ? { type: 'navigate', destination } : null;
      }
      case 'propose_category_add': {
        const args = read(categoryAddArgs);
        if (!args) return null;
        return {
          type: 'addCategory',
          name: args.name,
          subGroup: args.subGroup,
          parentName: args.parentName?.trim() || null,
          icon: args.icon,
          description: args.description ?? '',
          examples: args.examples ?? [],
        };
      }
      case 'propose_category_update': {
        const args = read(categoryUpdateArgs);
        if (!args) return null;
        return {
          type: 'updateCategory',
          target: args.target,
          targetSubGroup: args.targetSubGroup,
          name: args.newName?.trim() || null,
          description: args.description,
          icon: args.icon,
          examples: args.examples,
          subGroup: args.newSubGroup,
        };
      }
      case 'propose_ai_settings': {
        const args = read(aiSettingsArgs);
        if (!args) return null;
        return { type: 'updateAiSettings', changes: args.changes.map((c) => compact(c)) };
      }
      case 'propose_budget': {
        const args = read(budgetArgs);
        if (!args) return null;
        return {
          type: 'setBudget',
          category: args.category,
          categorySubGroup: args.categorySubGroup,
          amount: { kind: args.amountKind, value: toMinorUnits(args.amount, currency) },
        };
      }
      case 'next_budget': {
        const args = read(nextBudgetArgs);
        if (!args) return null;
        return { type: 'nextBudget', skipCategory: args.skipCategory?.trim() || null };
      }
      case 'propose_entry_edit': {
        const args = read(entryEditArgs);
        if (!args) return null;
        return toEntryEditAction(args, currency);
      }
      case 'propose_category_delete': {
        const args = read(categoryDeleteArgs);
        if (!args) return null;
        return { type: 'deleteCategory', target: args.target, targetSubGroup: args.targetSubGroup };
      }
      case 'propose_budget_delete': {
        const args = read(budgetDeleteArgs);
        if (!args) return null;
        return {
          type: 'deleteBudget',
          category: args.category,
          categorySubGroup: args.categorySubGroup,
        };
      }
      case 'propose_recurrence': {
        const args = read(recurrenceArgs);
        if (!args) return null;
        return toRecurrenceAction(args, currency);
      }
      case 'propose_plan': {
        const args = read(planArgs);
        if (!args) return null;
        return toPlanAction(args, currency);
      }
      case 'propose_balance': {
        const args = read(balanceArgs);
        if (!args) return null;
        return { type: 'setBalance', amount: toMinorUnits(args.amount, currency) };
      }
      case 'propose_nudge': {
        const args = read(nudgeArgs);
        if (!args) return null;
        return { type: 'nudge', message: args.message.trim() };
      }
      case 'show_attach_guide':
        return { type: 'showAttachGuide' };
      default:
        issues.push('tool: unknown');
        return null;
    }
  })();

  if (candidate === null) return { kind: 'invalid', issues };
  if (typeof candidate === 'object' && 'parseText' in candidate) {
    return { kind: 'parseEntries', text: String(candidate.parseText) };
  }
  const action = assistantActionSchema.safeParse(candidate);
  return action.success
    ? { kind: 'action', action: action.data }
    : { kind: 'invalid', issues: describeIssues(action.error) };
}
