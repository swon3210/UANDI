# 페이지 명세: 현금흐름 — 앞으로의 돈 (/inner/cashbook/cashflow)

> **상태: 1차·2차 구현됨 (2026-12-21).** 기존 현금흐름(결제일·주 단위 카드 목록, AI 예상 내역)을 이 명세로 **대체**했고, 말랑이에게 말해서 계획·잔액을 넣고 묻는 2차까지 붙였다.
> **날짜 고르기 추가 (2026-12-26).** 결론 카드가 늘 3개월 뒤만 말하던 것을, 1년 안에서 날짜를 골라 그날 얼마가 있는지 보게 바꿨다.
> 관련: `cashflow-recurrence-integration.md`(정기 발생 → 예측 파생, G1/G2), `cashbook-calendar.md`(예정 점·프롬프트),
> `cashbook-annual-plan.md`(예산), `cashbook-assistant.md`(말랑이), `10-i18n.md`

## 목적

화면 하나가 한 가지 질문에 답한다. **"이대로 가면 언제, 얼마가 남아?"** "언제"는 사용자가 고른다.

예전 화면은 결제일·주 단위로 끊은 카드에 들어올/나갈/남는 돈을 늘어놓을 뿐이라, 가장 빠듯한 날이나 몇 달 뒤
잔액은 사용자가 카드를 넘기며 직접 계산해야 했다. 사람별 시작 잔액을 넣기 전에는 화면이 열리지도 않았고,
AI 예상 내역은 기기마다 따로 저장(localStorage)돼 짝꿍과 같은 숫자를 보지 못했다. 앞으로 쓸 큰돈(이사비, 보너스)을
넣을 곳도 없었다.

## 범위

### 1차 (이 명세의 구현 범위)

- 결론 카드: 오늘 예상 잔액, 고른 날(처음에는 3개월 뒤)의 잔액과 근거, 가장 빠듯한 날
- 월별 요약(들어올 · 나갈 · 변동 지출 예상 · 월말 잔액)
- 다가오는 돈 목록(정기 발생 · 계획 · 미리 적은 내역)
- **계획**(일회성 수입·지출) 수정 · 삭제. 추가는 2차부터 말랑이로만 한다
- **실제 잔액 입력**: 커플 합계 한 숫자. 잔액이 없어도 화면은 열린다(순변화 모드)
- 변동 지출 예측: 예산 기반(없으면 최근 3개월 평균)
- 기존 기능 제거(「제거」)

### 2차 (말랑이)

- 말랑이 도구 `read_forecast`, `propose_plan`, `propose_balance`(「말랑이」)
- 확인 카드에 반영 전/후 미니 그래프
- 현금흐름 화면의 "말랑이에게 계획 말하기" 버튼 — 계획을 넣는 유일한 입구

### 3차 (덤)

- 대시보드 "들어올 돈" 카드를 예상 잔액 미니 카드(스파크라인 + 한 줄 결론)로 교체
- "만약에" — 저장하지 않고 숫자만 미리 보는 시뮬레이션

### 범위 밖

- 사람별 잔액(각자 잔액). 커플 합계 하나만 다룬다
- 반복 계획. 반복은 카테고리의 정기 발생(`recurrence`)이 단일 출처다
- 오늘 이전 날짜, 1년이 넘는 날짜 고르기

## 내비게이션

`.claude/rules/cashbook-navigation.md` 트리에서 현금흐름을 **대시보드 직속**으로 옮긴다.

- 하단 탭 화면이라 헤더는 `PageHeader`(좌측 빈칸, `cashflow-header`)다. ←는 없다(`cashbook-bottom-nav.md`).
- 진입점: 하단 탭, 대시보드 "들어올 돈" 카드의 "현금흐름 보기".
- 경로(`/inner/cashbook/cashflow`)와 화면 이름("현금흐름")은 바꾸지 않는다. 딥링크·말랑이 `navigate`(`page: 'cashflow'`)가 그대로 동작한다.

## UI 구성

```
┌──────────────────────────────────┐
│ ← 현금흐름                         │
├──────────────────────────────────┤
│ ┌ 결론 카드 ─────────────────────┐ │
│ │ 오늘 예상 잔액  1,820,000원      │ │
│ │ [3월 20일 (토) ▾]에는            │ │  ← 누르면 날짜 시트
│ │ 4,200,000원 남아요               │ │  ← 고른 날 잔액 (큰 글씨)
│ │ 오늘부터 그날까지                 │ │
│ │  들어올           +9,600,000     │ │  ← 왜 이 금액인지
│ │  나갈             -3,350,000     │ │
│ │  변동 지출        -3,870,000     │ │
│ │ ▼ 가장 빠듯한 날 1월 24일 · 380,000원│ │
│ │ 12월 18일에 입력한 잔액 기준 [실제 잔액 입력]│
│ └───────────────────────────────┘ │
│ [ 12월 남은 기간 | 1월 | 2월 | … ] │  ← 월별 요약 1년 치. 누르면 그 달 말일이 골라진다
│  들어올 +3,200,000                  │
│  나갈   -1,450,000                  │
│  변동 지출 예상 -900,000 (예산)     │
│  월말 2,640,000                     │
├──────────────────────────────────┤
│ 다가오는 돈                         │
│ 12월 25일 (금)                      │
│  💰 정기급여        +3,200,000 [정기]│
│ 1월 2일 (토)                        │
│  🏠 월세              -550,000 [정기]│
│ 1월 15일 (금)                       │
│  ✈️ 제주 여행        -1,500,000 [계획]│  ← 누르면 계획 수정 시트
│          (🐹 말랑이에게 계획 말하기) │  ← 떠 있는 버튼(FAB)
└──────────────────────────────────┘
```

### 결론 카드 (`ForecastSummaryCard`)

잔액이 있을 때(`mode: 'balance'`)

- 첫 줄: "오늘 예상 잔액" + 금액(`forecast-today-balance`).
- 결론: "{고른 날}에는" / "{금액} 남아요"(`forecast-end-balance`). 고른 날 잔액이 음수면 "{금액} 모자라요"
  (`text-destructive`, 금액은 절댓값). 날짜는 버튼(`forecast-date-button`, ▾)이고 누르면 날짜 시트가 열린다.
- 근거(`forecast-breakdown`): "오늘부터 그날까지" 들어올 · 나갈 · 변동 지출 합. `오늘 예상 잔액 + 들어올 − 나갈 − 변동 지출 = 고른 날 잔액`이
  늘 맞는다. 오늘을 골랐으면 그리지 않는다. 변동 지출 근거가 없으면 변동 지출 줄을 뺀다.
  1년이면 금액이 천만 원대를 넘어 가로로 늘어놓으면 줄이 깨지므로 한 줄에 하나씩 쓴다.
- 고른 날이 기본 날짜(3개월 뒤)보다 뒤면 근거 아래에 안내(`forecast-far-notice`): "예산과 정기 수입·지출로 어림한 금액이라
  실제와 다를 수 있어요".
- 최저점은 **보는 기간**(「날짜 고르기」) 안에서 찾는다. 최저점 줄(`forecast-lowest`): "가장 빠듯한 날 {날짜} · {금액}". 최저점이 음수면 줄 전체를
  `text-destructive`로 바꾸고 "{날짜}에 {절댓값} 모자라요"로 쓴다. 최저점이 오늘이면 이 줄을 그리지 않는다
  (줄어들 일이 없다는 뜻이다).
- 기준점 줄: "{기준일}에 입력한 잔액 기준"(기준일이 올해가 아니면 연도까지 적는다. 12월 26일에 "12월 31일에 입력한"이라고
  쓰면 앞날처럼 읽힌다) + `실제 잔액 입력` 버튼(`forecast-balance-button`).
  버튼 이름은 잔액이 있든 없든 같다. "맞추기"는 무엇을 하는지 알기 어렵다는 의견이 있어 쓰지 않는다.
- 기준일이 오늘보다 **60일 넘게** 지났으면 기준점 줄 아래에 안내(`forecast-stale-notice`):
  "실제 잔액을 입력한 지 {n}일 지났어요. 통장 잔액과 다르면 다시 입력해 주세요".

잔액이 없을 때(`mode: 'delta'`)

- 첫 줄 없음. 결론: "{고른 날}까지" / "{금액} 늘어나요" 또는 "{금액} 줄어요"(`forecast-end-balance`, 절댓값).
- 최저점 줄: "가장 많이 줄어드는 날 {날짜} · {금액}"(오늘 대비, 줄어드는 경우만).
- 안내 + 버튼: "통장에 있는 돈을 입력하면 실제로 얼마 남는지 보여 드려요" + `실제 잔액 입력`(`forecast-balance-button`).

### 날짜 고르기 (`ForecastDateSheet`)

- **고를 수 있는 날**: 오늘 ~ 1년 뒤 하루 전(예측 기간 전체). 처음에는 3개월 뒤 하루 전(**기본 날짜**)이다.
- **보는 기간**: 오늘 ~ 기본 날짜와 고른 날 중 늦은 날. 최저점과 다가오는 돈의 정기 발생은 이 기간만 본다. 가까운 날을 골라도
  "그 뒤에 더 빠듯한 날이 있다"는 사실과 목록이 사라지지 않게 하려는 것이다.
- 고른 날은 주소의 `?date=YYYY-MM-DD`에 둔다(대시보드 필터와 같은 `history.replaceState`). 말랑이에 다녀오거나 새로고침해도 남는다.
  기본 날짜면 쿼리를 지운다. 형식이 틀리거나 범위 밖이면 기본 날짜로 본다.

날짜 시트(`forecast-date-sheet`, overlay-kit + 바텀 시트). 제목 "언제가 궁금해요?".

- 위: 고른 날과 그날 잔액(`forecast-date-balance`). 날짜를 누를 때마다 바로 바뀌어 여러 날을 견줄 수 있다. 결론 카드도 같이 바뀐다.
- 바로가기(`forecast-date-shortcut`, `data-kind`)
  - `monthEnd` "이번 달 말". 오늘이 말일이면 없다.
  - `payday` "{카테고리} 전날": 3개월 안의 정기 수입 가운데 금액이 가장 큰 카테고리의 다음 발생일 하루 전. 그날이 오늘 이전이거나
    오늘이면 그다음 발생일로 한다. 정기 수입이 없으면 없다.
  - `default` "3개월 뒤".
- 달력: 한 달씩. 이전·다음 달 버튼(`forecast-date-prev`/`-next`)은 예측 기간을 벗어나지 않는다. 범위 밖 날짜는 누를 수 없다.
  들어올 돈이 있는 날은 초록 점, 나갈 돈이 있는 날은 빨간 점을 찍고 아래에 범례를 둔다(변동 지출은 매일이라 찍지 않는다).
- [이 날로 보기](`forecast-date-done`)는 시트를 닫는다. 바깥을 눌러 닫아도 고른 날은 남는다.

### 일별 그래프는 두지 않는다

처음에는 결론 카드 아래에 일별 잔액 그래프가 있었다. 실제로 써 보니 왜 있는지 알 수 없다는 의견이 나와 뺐다.
이 화면이 답할 질문(그날 얼마 남나, 언제가 가장 빠듯한가)은 결론 카드가 글로 답하고, 달별 흐름은 월별 요약이 보여 준다.

### 월별 요약 (`ForecastMonthStrip`)

- 기간이 걸치는 달마다 카드 하나(이번 달은 "12월 남은 기간", 마지막 달은 기간 끝까지 — "12월 20일까지"). 1년 치를 모두 그린다.
- 카드를 누르면 그 달 말일(마지막 카드는 기간 끝)이 고른 날이 된다. 고른 날과 같은 카드는 테두리로 표시한다(`aria-pressed`).
- 카드 내용: 들어올(`text-income`), 나갈(`text-expense`, 정기·계획·미리 적은 내역 합), 변동 지출 예상
  (`forecast-month-variable`, 근거 라벨 "예산" / "최근 3개월 평균" — 달마다 다를 수 있다), 월말 잔액(잔액 모드) 또는 월말 변화(순변화 모드).
- 변동 지출 근거가 없으면(예산도 과거 내역도 없음) 변동 지출 줄 대신 "변동 지출은 빠져 있어요" 한 줄.
- 가로 스크롤(`overflow-x-auto snap-x`). 카드 폭 `min-w-[176px]`. 스크롤바는 숨긴다.
- 스냅 위치는 화면 끝이 아니라 다른 카드와 같은 좌우 여백이다(`px-4`와 `scroll-px-4`를 함께 쓴다).

### 다가오는 돈 (`ForecastUpcomingList`)

- 머리글 "다가오는 돈". 직접 적는 `+ 계획` 버튼과 추가 폼은 두지 않는다 — 계획은 화면 아래에 떠 있는
  [말랑이에게 계획 말하기]로만 넣는다(「현금흐름 화면의 입구」).
- 날짜별 묶음(`dateFormat('monthDayWeekday')`), 그 안에 항목 행(`forecast-item`, `data-source`).
- 행: 카테고리 아이콘(`CategoryIcon`), 라벨, 보조 줄, 금액(`formatAmount`), 출처 배지(`Badge variant="outline"`).

| 출처 `source` | 라벨                    | 보조 줄                     | 배지 | 누르면               |
| ------------- | ----------------------- | --------------------------- | ---- | -------------------- |
| `recurrence`  | 카테고리 이름           | 정기 발생 표기("매월 25일") | 정기 | 없음(설명 툴팁 없음) |
| `plan`        | 계획 이름               | 카테고리 이름               | 계획 | 계획 수정 시트       |
| `entry`       | 내역 설명 또는 카테고리 | 카테고리 이름               | 기록 | 없음                 |

- 정기 발생은 보는 기간까지만, 계획과 미리 적은 내역은 1년 치를 모두 보여 준다. 정기 발생까지 1년 치를 펼치면 목록이 같은 줄로
  덮이고, 계획은 숨기면 고치거나 지울 길이 없어지기 때문이다.
- `entry`는 오늘 이후 날짜로 **미리 적은** 실제 내역이다. 오늘 이전 내역은 목록에 나오지 않는다(잔액에만 반영).
- 오늘 날짜로 실제 기록한 내역도 목록에 나오지 않는다(이미 오늘 예상 잔액에 들어 있다).
- 비었을 때(`forecast-empty`): "앞으로 잡힌 수입·지출이 없어요" + "월세·월급은 카테고리의 정기 발생에,
  한 번뿐인 큰돈은 말랑이에게 "다음 달 보너스 200만원 들어와"처럼 말해 보세요". `EmptyState`를 쓰고 버튼은 넣지 않는다(떠 있는 버튼과 겹친다).

### 고정 지출 등록 제안

기존 `RecurrenceSuggestionCard` 목록(`recurrence-suggestion-list`)은 그대로 두고, 월별 요약과 다가오는 돈 사이에 둔다.
동작·테스트 ID는 바꾸지 않는다.

### 계획 시트 (`ForecastPlanForm`)

이미 넣은 계획을 눌렀을 때 열리는 **수정·삭제** 시트. 새 계획은 말랑이로만 넣는다.
overlay-kit + `Sheet`(바텀 시트, `rounded-t-[20px] max-h-[90vh]`). `forecast-plan-sheet`.

| 필드     | 컨트롤                                     | 검증                                                              |
| -------- | ------------------------------------------ | ----------------------------------------------------------------- |
| 종류     | `Tabs` 지출 / 수입                         | 계획의 종류                                                       |
| 이름     | `Input` (`forecast-plan-name`)             | 필수, 1~30자. 예: "제주 여행", "연말 보너스"                      |
| 금액     | 금액 입력 (`forecast-plan-amount`)         | 필수, 1 이상 정수                                                 |
| 날짜     | `Input type="date"` (`forecast-plan-date`) | 필수, 오늘 ~ 예측 기간 끝(1년 뒤 하루 전)                         |
| 카테고리 | `Select` (`forecast-plan-category`)        | 필수. 종류의 카테고리 목록. 종류를 바꾸면 그 종류의 첫 카테고리로 |

- 저장 버튼 `forecast-plan-save`, 삭제 버튼 `forecast-plan-delete`(`variant="ghost"` 위험 색). 삭제는 누르면 바로 지운다(되돌리기 토스트 없음).
- 폼은 React Hook Form + Zod + shadcn `<Form>`.

### 잔액 시트 (`ForecastBalanceForm`)

`forecast-balance-sheet`. 제목 "실제 잔액 입력", 입력란 이름 "지금 가진 돈".

- 금액 하나(`forecast-balance-input`, 0 이상 정수). 기존 기준점이 있으면 지금 계산된 오늘 예상 잔액을 기본값으로 채운다.
- 안내: "둘의 통장과 현금을 합친 지금 금액을 넣어 주세요. 대략이어도 괜찮아요. 이 금액부터 앞으로의 잔액을 다시
  계산하고, 적어 둔 내역은 바뀌지 않아요."
- 저장(`forecast-balance-save`) → 기준점 = (오늘, 금액). 토스트 "잔액을 저장했어요".

## 기술 명세

### 데이터

새 컬렉션은 없다.

| 무엇           | 저장                                                            | 비고                      |
| -------------- | --------------------------------------------------------------- | ------------------------- |
| 잔액 기준점    | `couples/{coupleId}/meta/cashflow`의 `balanceAnchor` 필드       | 아래                      |
| 계획           | `couples/{coupleId}/cashbookPredictions` (`source: 'calendar'`) | 기존 타입 그대로          |
| 정기 발생      | 카테고리 `recurrence`                                           | 기존. G1/G2 게이트 그대로 |
| 변동 지출 예산 | `annualPlans/{planId}/items`                                    | 기존                      |

#### 잔액 기준점

```ts
// CashflowSettings에 추가
balanceAnchor?: {
  /** 기준일 끝(그날 기록한 내역까지 반영된) 커플 합계 잔액 */
  amount: number;
  /** 기준일 00:00 */
  date: Timestamp;
  updatedBy: string;
  updatedAt: Timestamp;
};
```

- 저장은 `setDoc(merge: true)`. 다른 필드(`paydays` 등 레거시)는 건드리지 않는다.
- **레거시 변환(읽기 시점)**: `balanceAnchor`가 없고 `initialDate`가 있으면 `{ amount: initialCash, date: initialDate - 1일 }`로
  읽는다. 예전 정의는 "기준일 **시작** 시점의 현금"이라, 하루 전 끝의 잔액과 같다. 마이그레이션 쓰기는 하지 않는다.
  예전 `currentCash`만 있는 문서는 기존 읽기 경로(`services/cashflow-settings.ts`)가 이미 `initialCash/initialDate`로 바꿔 준다.
- `initialCashByUid`(사람별)는 더 읽지 않는다. 합계(`initialCash`)만 쓴다.

#### 계획

`CashbookPrediction` 그대로. 새로 만들 때:

```ts
{ source: 'calendar', status: 'predicted', type, amount, category, description: 이름, date,
  recurrenceKey: null, confidence: 1, rejectedUntil: null, linkedEntryId: null, promptDismissed: false, createdBy: uid }
```

- 내역 화면의 예정 점·확정/거절 프롬프트(`useDayPredictions`, `PredictionPromptList`)와 지난 계획 회고 배너가
  **그대로** 이어진다. 계획한 날에 내역 화면에서 ✓를 누르면 실제 내역이 생기고 예측은 `confirmed`가 된다.
- 현금흐름은 `status === 'predicted'`인 계획만 더한다(`promptDismissed`와 무관 — 가계부 프롬프트만 닫은 계획도 잔액엔 남는다).
- `cashbook-core`의 `PredictionSource` 주석에서 `calendar`를 "사용자가 넣은 계획"으로 고친다. `llm`은 타입에서 뺀다.

### 계산 (`apps/web/src/utils/forecast.ts`, 순수 함수)

Firebase에 의존하지 않는다(`Date`·숫자만). 화면 훅과 2차의 말랑이 서버 읽기(`assistant-data-core`)가 같은 함수를 쓴다.

```ts
export const FORECAST_HORIZON_MONTHS = 12; // 계산하고 고를 수 있는 기간
export const FORECAST_DEFAULT_MONTHS = 3; // 처음 보여 주는 날
export const STALE_ANCHOR_DAYS = 60;

type ForecastSource = 'recurrence' | 'plan' | 'entry';

type ForecastInputEntry = {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  description: string;
  date: Date;
};
type ForecastInputPlan = ForecastInputEntry; // id = prediction id
type ForecastInputOccurrence = {
  categoryId: string;
  categoryName: string;
  type: 'income' | 'expense';
  amount: number;
  date: Date;
  note: string;
};

type ForecastInput = {
  today: Date; // 기기 기준 오늘(시각 무시)
  anchor: { amount: number; date: Date } | null;
  /** 이번 달 1일과 (기준일+1) 중 이른 날 ~ 기간 끝의 실제 내역 */
  entries: ForecastInputEntry[];
  /** status === 'predicted'인 계획 */
  plans: ForecastInputPlan[];
  /** buildRecurrenceOccurrences 결과(게이트 미적용) */
  occurrences: ForecastInputOccurrence[];
  /** 변동 지출 월 예상: 'YYYY-MM' → 금액, 근거 */
  variable: {
    byMonth: Record<string, number>;
    basis: 'budget' | 'average' | 'none';
    spentThisMonth: number;
    /** 최근 3개월 월평균. 이번 달 몫을 다 썼을 때만 쓴다. 모르면 생략 */
    monthlyAverage?: number;
  };
  horizonMonths?: number;
};

type ForecastItem = {
  id: string;
  source: ForecastSource;
  type: 'income' | 'expense';
  amount: number;
  label: string;
  category: string;
  note: string;
  date: Date;
};
type ForecastDay = {
  key: string;
  date: Date;
  inflow: number;
  outflow: number;
  variable: number;
  balance: number;
  items: ForecastItem[];
};
type ForecastMonth = {
  key: string;
  start: Date;
  end: Date;
  partial: 'start' | 'end' | null;
  inflow: number;
  outflow: number;
  variable: number;
  variableBasis: 'budget' | 'average' | 'none';
  endBalance: number;
};

type Forecast = {
  mode: 'balance' | 'delta';
  todayBalance: number; // delta 모드면 0
  anchorDate: Date | null;
  anchorAgeDays: number | null;
  isStale: boolean;
  days: ForecastDay[]; // 오늘 ~ 기간 끝, 하루 하나
  months: ForecastMonth[];
  items: ForecastItem[]; // 다가오는 돈(오늘 이후 날짜 순)
  variableBasis: 'budget' | 'average' | 'none';
};

export function buildForecast(input: ForecastInput): Forecast;

/** 고른 날에서 본 예측. selected가 없거나 범위 밖이면 기본 날짜 */
type ForecastView = {
  key: string; // 고른 날 'YYYY-MM-DD'
  date: Date;
  balance: number;
  isFar: boolean; // 기본 날짜보다 뒤
  inflow: number; // 오늘 ~ 고른 날 합
  outflow: number;
  variable: number;
  until: Date; // 보는 기간의 마지막 날
  lowest: { date: Date; balance: number }; // 보는 기간에서
  items: ForecastItem[]; // 다가오는 돈에 보일 항목
};
export function viewForecast(forecast: Forecast, selected?: string | null): ForecastView;
```

규칙

1. **기간**: 오늘 00:00 ~ `today + horizonMonths개월`의 하루 전 끝(12개월이면 12/21 ~ 이듬해 12/20). `days`는 이 날짜들을 하루씩.
2. **오늘 예상 잔액**(잔액 모드): `anchor.amount + Σ(실제 내역: 기준일 < 날짜 ≤ 오늘)`. 수입 +, 지출 −.
   순변화 모드는 0에서 시작한다.
3. **날짜별 변화**
   - 실제 내역: 오늘 **이후** 날짜(미리 적은 내역)만 그날 `items`(`entry`)와 잔액에 더한다. 오늘 이하 날짜는 2에 이미 들어 있다.
   - 계획: 날짜가 오늘 이상이고 기간 안인 것. `plan` 항목.
   - 정기 발생: `recurrenceTransactions`의 G1/G2를 그대로 쓴다 — 같은 카테고리 이름의 실제 내역(`entries`, 이번 달 포함)이나
     같은 달 계획이 있으면 그 달 발생분은 뺀다. `recurrence` 항목(id `recurrence-{categoryId}-{YYYY-MM-DD}`).
   - 변동 지출: 4.
4. **변동 지출 분배**
   - 이번 달: `max(0, byMonth[이번 달] − spentThisMonth)`를 **내일 ~ 말일**에 고르게 나눈다(오늘 쓴 돈은 실제 내역으로 들어간다).
     말일이 오늘이면 0.
     **이번 달 몫을 이미 다 썼으면**(차이가 0 이하) 말일까지 한 푼도 안 쓴다고 보지 않고, 최근 3개월 월평균 ÷ 그 달 날짜 수 × 남은 날로
     잡는다. 그 달 카드의 근거 라벨은 "최근 3개월 평균"이다. 지난 내역이 없으면 0.
   - 다음 달부터: `byMonth[그 달]`을 그 달 날짜 수로 나눠 매일 뺀다. 기간 끝 달은 기간 안의 날짜만큼만.
   - 원 단위 정수: 하루 몫은 내림, 나머지는 그 구간의 마지막 날에 더한다.
   - `items`에는 넣지 않는다(목록이 하루 단위 잡음으로 덮이지 않게). 월별 요약과 예상 잔액에만 보인다.
5. **잔액**: `balance[d] = balance[d-1] + inflow[d] − outflow[d] − variable[d]`, `balance[-1] = todayBalance`.
6. **최저점**(`viewForecast`): 보는 기간의 `days`에서 잔액이 가장 낮은 날(같으면 이른 날).
7. **월별**: 그 달에 걸친 `days`의 합. `endBalance` = 그 달 마지막 날의 잔액.
8. **기준점 나이**: `today − anchor.date`(일). `isStale = 나이 > 60`.

### 변동 지출 근거 (훅에서 만든다)

`useForecast` 훅이 `variable`을 만든다.

- **변동 카테고리** = 지출 카테고리 중, 정기 발생이 예측에 포함되는 것(`recurrence.enabled && expectedAmount > 0`)을 **뺀** 나머지.
  정기 발생으로 이미 잡힌 고정 지출을 예산으로 한 번 더 빼지 않기 위해서다.
- **예산(`basis: 'budget'`)**: 올해 예산 플랜이 있으면, 기간이 걸치는 달마다 변동 카테고리 예산 항목의 `monthlyAmounts[월]` 합.
  그 해의 플랜이 없는 달(예: 12월에 본 1~3월)은 **가장 최근 플랜의 같은 달** 값을 쓴다.
- **평균(`basis: 'average'`)**: 예산 플랜이 하나도 없으면, 지난 3개의 **꽉 찬 달**의 변동 카테고리 지출 합 ÷ 3을 매달 같은 값으로 쓴다.
- 둘 다 0이면 `basis: 'none'`.
- 지난 3개월 내역은 필요할 때만 읽는다(`needsPastEntries`): 예산 플랜이 하나도 없을 때, 그리고 이번 달 예산을 다 썼을 때.
- `spentThisMonth` = 이번 달 1일 ~ 오늘의 변동 카테고리 지출 합.
- 계획은 예산과 **따로** 더한다. 계획은 "예산 밖의 큰돈"을 적는 곳이라는 전제다(시트 설명에도 쓴다:
  "생활비처럼 매달 쓰는 돈은 예산으로 계산돼요. 여기에는 한 번뿐인 큰돈을 적어 주세요").

### 조회 (Firestore 규칙 준수)

| 데이터           | 쿼리                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| 설정(기준점)     | `meta/cashflow` 문서 1개                                                                       |
| 실제 내역        | `useCashbookEntriesInRange(min(이번 달 1일, 기준일+1), 기간 끝)` — 날짜 범위 필터              |
| 계획             | `useActivePredictions(오늘)` (기존, 날짜 하한 필터)                                            |
| 카테고리         | 기존 캐시                                                                                      |
| 예산             | `useAnnualPlan(올해·기간 끝 해)` + 항목, 올해가 없으면 전년도. 항목은 플랜 하위 컬렉션         |
| 평균용 과거 내역 | 예산이 없거나 이번 달 예산을 다 썼을 때만 `useCashbookEntriesInRange(3개월 전 1일, 지난달 말)` |

기준점이 아주 오래되면 내역 조회 범위가 길어진다. 60일 넘으면 「오래된 기준점」 안내로 다시 입력하기를 권한다
(조회를 자르지는 않는다 — 자르면 잔액이 틀린다).

### 훅 · 서비스

| 이름                                             | 위치                            | 역할                                                           |
| ------------------------------------------------ | ------------------------------- | -------------------------------------------------------------- |
| `useForecast(coupleId)`                          | `hooks/useForecast.ts`          | 위 조회 + `buildForecast`. `{ forecast, isLoading, settings }` |
| `useSetBalanceAnchor`                            | `hooks/useCashflowSettings.ts`  | 기준점 저장 mutation                                           |
| `useAddPlan` / `useUpdatePlan` / `useDeletePlan` | `hooks/usePredictions.ts`       | 계획 쓰기. 성공 시 예측·현금흐름 쿼리 무효화                   |
| `setBalanceAnchor`                               | `services/cashflow-settings.ts` | `setDoc(merge)`                                                |
| `resolveBalanceAnchor`                           | `utils/forecast.ts`             | 설정 → 기준점(레거시 변환 포함), 순수 함수                     |

### 컴포넌트

모두 `apps/web/src/components/cashbook/forecast/`. 프레젠테이션 컴포넌트이며 데이터 훅을 부르지 않는다. 스토리를 같이 쓴다.
스토리 공용 목 데이터는 `ForecastSummaryCard.stories.tsx`에 두고 `excludeStories`로 뺀다(한글 데이터라 `.ts`에 두면 하드코딩 검사에 걸린다).

| 컴포넌트               | 역할              | 스토리                                                                                                                              |
| ---------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `ForecastSummaryCard`  | 결론 카드         | 잔액 모드 / 가까운 날 / 3개월 넘은 날 / 오늘 / 최저점 음수 / 잔액 음수 / 순변화 늘어남·줄어듦 / 오래된 기준점(지난해) / 최저점=오늘 |
| `ForecastDateSheet`    | 날짜 시트         | 기본 / 모자라는 날 / 정기 수입 없음 / 순변화 / 마지막 달                                                                            |
| `ForecastMonthStrip`   | 월별 요약         | 예산 근거 / 고른 달 / 이번 달만 평균 / 평균 근거 / 근거 없음 / 순변화                                                               |
| `ForecastUpcomingList` | 다가오는 돈       | 기본(세 출처) / 빈 상태 / 긴 라벨                                                                                                   |
| `ForecastPlanForm`     | 계획 수정 폼      | 수정 / 카테고리 없음                                                                                                                |
| `ForecastBalanceForm`  | 실제 잔액 입력 폼 | 처음 / 기존 값 있음                                                                                                                 |
| `ForecastSkeleton`     | 로딩              | 기본                                                                                                                                |

### i18n

새 문구는 `cashbook.json`의 `forecast` 네임스페이스에 둔다. `cashflow`에는 화면 제목(`title`)과 고정 지출 등록 제안 문구(`movedDescription`)만 남기고 나머지는 지웠다. 금액은 `formatCurrency`/`formatAmount`,
날짜는 `dateFormat()`. 영어 문구도 함께.

## 제거

| 대상                                                                                                                                                               | 이유                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `CashflowCard`, `CashflowCardList`, `CashflowTransactionRow` (+스토리)                                                                                             | 기간 카드 UI 대체                                                      |
| `CashflowBaselineCard`, `CashflowNegativeBanner`, `useCashflowNegativeAlert`                                                                                       | 결론 카드·최저점으로 대체                                              |
| `CashflowSettingsForm` (+스토리)                                                                                                                                   | 사람별 시작 잔액 → 잔액 시트                                           |
| `useCashflowCalendar`, `useCashflowPrediction`                                                                                                                     | `useForecast`로 대체                                                   |
| `utils/cashflow.ts`의 결제일·주 단위·카드·LLM 함수                                                                                                                 | 정기 발생 파생 함수만 남겨 옮긴다                                      |
| `/api/ai/predict-cashflow`, `services/ai.ts`의 `predictCashflow`                                                                                                   | AI 예상 내역 제거                                                      |
| AI 설정의 「현금흐름 예측」(`CashflowPredictionPreferences`, `cashflowPrediction` 설정, 말랑이 `updateAiSettings`의 해당 섹션·`excludeCategory`/`includeCategory`) | 쓰는 곳이 없어진다. 저장된 값은 `aiPreferencesSchema`가 읽을 때 버린다 |
| E2E `cashflow-calendar`, `cashflow-llm-prediction`, `cashflow-per-person`, `cashflow-recurrence`                                                                   | `cashflow-forecast.spec.ts`로 대체                                     |

`CashflowSettings.paydays`·`variableMode`·`initialCashByUid`는 타입에 `@deprecated`로 남긴다(저장된 문서 호환).

## E2E (`e2e/specs/cashflow-forecast.spec.ts`)

| 시나리오                                                                                                       |
| -------------------------------------------------------------------------------------------------------------- |
| 잔액이 없으면 순변화 모드로 열리고, 계획 지출만큼 줄어든다고 보여 준다                                         |
| 잔액을 넣으면 오늘 예상 잔액과 기간 끝 잔액이 바뀌고, 설정 문서에 기준점이 저장된다                            |
| 기준일 다음 날부터 기록한 내역이 오늘 예상 잔액에 더해진다                                                     |
| 레거시 설정(시작 잔액·기준 날짜)을 기준점으로 읽는다                                                           |
| 기준점이 60일 넘었으면 다시 입력하라는 안내가 뜬다                                                             |
| 말랑이에게 말해 넣은 계획이 다가오는 돈에 [계획]으로 보이고 끝 잔액에 반영된다(예측 문서 `source: 'calendar'`) |
| 계획을 눌러 금액을 고치고, 지운다                                                                              |
| 정기 발생이 [정기]로 보이고, 같은 달 실제 내역을 적으면 그 달 발생분이 빠진다                                  |
| 잔액이 모자라는 날이 있으면 최저점 줄이 "모자라요"로 바뀐다                                                    |
| 예산이 있으면 다음 달 변동 지출 예상이 그 달 예산(정기 발생 카테고리 제외)이다                                 |
| 날짜 시트에서 날짜를 고르면 결론·근거가 그날 기준으로 바뀌고, 새로고침해도 남는다                              |
| 바로가기(이번 달 말, 급여 전날, 3개월 뒤)로 고른다                                                             |
| 월별 카드를 누르면 그 달 말일이 골라진다                                                                       |
| 3개월 넘은 날을 고르면 그 사이 계획이 잔액에 반영되고 어림 안내가 뜬다                                         |
| 가까운 날을 골라도 그 뒤의 가장 빠듯한 날을 알려 준다                                                          |
| 기준일이 지난해면 연도까지 적는다                                                                              |
| 이번 달 예산을 다 썼으면 이번 달 변동 지출은 최근 3개월 평균으로 잡는다                                        |
| 범위 밖 `?date`는 기본 날짜로 본다                                                                             |
| ← 뒤로가기 딥링크 폴백은 대시보드다                                                                            |

## 말랑이 (2차)

계획은 말랑이에게 말해서 넣는다(고치고 지우는 일은 화면에서도 된다). 잔액은 화면에서 직접 넣을 수도, 말로 넣을 수도 있다. 말랑이는 지금까지처럼
**제안만** 하고, 저장은 사용자가 확인 카드의 버튼을 눌러야 한다.

| 말                                                                          | 도구              | 결과                                   |
| --------------------------------------------------------------------------- | ----------------- | -------------------------------------- |
| "3월 15일에 보너스 200만원 들어와", "다음 달 말에 이사비 300만원 나갈 거야" | `propose_plan`    | 계획 추가 확인 카드(반영 전/후)        |
| "보너스 계획 250만원으로 바꿔줘", "이사비 날짜 2월 28일로 옮겨줘"           | `propose_plan`    | 계획 수정 확인 카드                    |
| "보너스 계획 지워줘"                                                        | `propose_plan`    | 계획 삭제 확인 카드                    |
| "지금 통장에 520만원 있어", "잔액 520만원으로 맞춰줘"                       | `propose_balance` | 실제 잔액 저장 확인 카드               |
| "3월 말에 얼마 남아?", "돈 모자라는 날 있어?", "다음 달 말 잔액 얼마야?"    | `read_forecast`   | 말로 답 + "자세히 보기"(현금흐름 화면) |

- 이미 쓴 돈·번 돈("오늘 점심 9천원")은 지금처럼 `record_entries`, 매달 반복되는 돈("월세 매달 25일")은
  `propose_recurrence`다. **한 번뿐인 앞으로의 돈**만 계획이다.
- "다음 달에 고정 지출 얼마 나가?"처럼 정기 발생만 묻는 말은 지금처럼 `read_recurring`이다.

### 도구 · 동작

| 도구              | 인자 (strict, 안 쓰는 값은 null)                                                                                                   | 동작(`assistantActionSchema`)             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `read_forecast`   | `date`(YYYY-MM-DD) 또는 `month`(YYYY-MM). 둘 다 null이면 3개월 뒤·최저점만                                                         | (읽기) 답 뒤에 `showDetails` → `cashflow` |
| `propose_plan`    | `operation`(add·update·remove), `name`, `targetDate`(수정·삭제할 계획의 날짜), `planType`, `amount`, `date`, `category`, `newName` | `setPlan`                                 |
| `propose_balance` | `amount`(지금 커플 합계 잔액)                                                                                                      | `setBalance`                              |

```ts
// lib/assistant/protocol.ts
{ type: 'setPlan', operation: 'add',
  plan: { name, type: 'income'|'expense', amount /* 최소 단위 양의 정수 */, date /* YYYY-MM-DD */, category: string|null } }
{ type: 'setPlan', operation: 'update',
  target: { name, date: string|null },
  changes: { name|null, type|null, amount|null, date|null, category|null } /* 하나 이상 */ }
{ type: 'setPlan', operation: 'remove', target: { name, date: string|null } }
{ type: 'setBalance', amount /* 0 이상 정수 */ }
```

- 모델의 금액은 통화 기본 단위(원), 앱은 최소 단위로 바꿔 검증한다(`toMinorUnits`). 계획 이름은 30자까지(계획 시트와 같다).
- 날짜는 모델이 기기 날짜(`today`) 기준으로 정한다. 연도를 말하지 않았으면 오늘 이후 가장 가까운 날.

### 브라우저 처리 (`useAssistant`)

1. 예측 원재료를 새로 읽는다(`services/forecast-raw.ts`의 `loadForecastRaw` — 화면 훅과 같은 조회).
2. 동작별로 확인한다.
   - **add**: 날짜가 오늘 이전이면 카드 없이 "지난 날짜예요"(쓴 돈이면 내역으로 적어 달라고 안내).
     카테고리는 같은 구분(수입/지출)에서 이름이 같은 것, 없으면 그 구분의 첫 카테고리.
   - **update·remove**: 사용자가 만든 계획(`status === 'predicted'`, 자동 예측 제외)에서 설명에 `target.name`이
     들어 있고(대소문자 무시), `target.date`가 있으면 그 날짜인 것을 찾는다. 0개면 "못 찾았어요", 2개 이상이면
     "○개예요, 날짜도 말해 주세요". 바꾼 날짜가 오늘 이전이면 add와 같이 거절.
   - **setBalance**: 지금 기준점과 금액이 같고 기준일이 오늘이면 "이미 그렇게 돼 있어요".
3. 원재료에 바꿀 값을 반영한 것과 반영하지 않은 것으로 `assembleForecast`를 두 번 돌려 **반영 전/후 요약**을
   카드에 담는다(직렬화 가능한 값만: 끝 잔액·최저점·일별 잔액 배열·모드). 기간은 오늘 ~ 3개월 뒤와 계획 날짜 중 늦은 날이다.
4. 사용자가 [넣기]·[바꾸기]·[지우기]·[저장]을 누르면 저장한다 — 계획은 `addPrediction`·`updatePrediction`·
   `deletePrediction`(`source: 'calendar'`, 화면의 계획 시트와 같은 값), 잔액은 `setBalanceAnchor`(오늘 기준).
   저장 뒤 예측·현금흐름 설정 캐시를 무효화한다.

### 확인 카드 (`ForecastProposalCard`)

```
┌───────────────────────────────────────┐
│ 계획을 넣을까요?                        │  ← 바꾸기·지우기·잔액은 제목만 다르다
│ ┌───────────────────────────────────┐ │
│ │ 💰 보너스        3월 15일 +2,000,000원 │ │  ← 계획 한 줄(수정이면 바뀌는 값: 전 → 후)
│ └───────────────────────────────────┘ │
│  ╲___    ___╱‾‾‾‾  (반영 후, 실선)        │  ← 미니 그래프: 반영 전(점선) / 반영 후(실선)
│      ‾‾‾‾          (반영 전, 점선)        │
│ 3개월 뒤     3,100,000원 → 5,100,000원    │
│ 가장 빠듯한 날  1월 10일 820,000원 → 그대로 │
│               [취소]  [넣기]            │
└───────────────────────────────────────┘
```

- 잔액 카드는 계획 줄 대신 "지금 잔액 ○원 → ○원"(처음이면 "처음 입력해요")을 보여 준다. 잔액이 없던 커플은
  반영 전이 순변화 모드라 끝 잔액 줄에 "줄어요/늘어요" 표현을 쓴다(결론 카드와 같은 문구).
- 계획 날짜가 예측 기간(1년) 뒤면 그래프·요약은 그대로이고 "1년 넘게 남아 예상 잔액에는 아직 반영되지 않아요"를 덧붙인다.
- 끝난 카드(done)는 반영 후 요약만 남기고 [현금흐름 보기] 링크를 붙인다.
- testid: `forecast-proposal-card`(`data-mode` = addPlan·updatePlan·removePlan·balance), `forecast-proposal-plan`,
  `forecast-proposal-end`, `forecast-proposal-lowest`, `forecast-proposal-chart`, `forecast-proposal-out-of-range`,
  `forecast-proposal-open`. 버튼은 공통 확인 카드(`ActionCard`)의 것을 쓴다.

### `read_forecast` 결과 (`assistant-data-core.summarizeForecast`)

서버가 Admin SDK로 화면과 같은 원재료를 읽어 `assembleForecast`를 그대로 돌린다(날짜는 기기 시간대 기준).
결과 금액은 커플 통화로 서식을 입힌 문자열이다.

```ts
type ForecastOutput = {
  today: string;
  /** balance: 잔액을 입력한 커플(금액이 잔액) / change: 잔액이 없어 오늘부터의 늘고 준 양 */
  mode: 'balance' | 'change';
  todayBalance: string | null;
  balanceSetOn: string | null; // 기준점 날짜
  balanceStale: boolean; // 60일 넘게 안 맞춤 → 답에서 맞춰 보라고 권한다
  horizonEnd: string; // 예측 마지막 날(1년 뒤 하루 전)
  end: { date: string; balance: string }; // 3개월 뒤(물은 날이 더 뒤면 그날)
  lowest: { date: string; balance: string; belowZero: boolean };
  /** date·month를 물었을 때 그 날(달은 그 달 마지막 날, 기간 끝을 넘지 않게)의 잔액 */
  at?: { date: string; balance: string };
  months: {
    month: string;
    inflow: string;
    outflow: string;
    variableSpending: string;
    endBalance: string;
  }[];
  upcoming: {
    date: string;
    label: string;
    type: 'income' | 'expense';
    amount: string;
    source: 'recurring' | 'plan' | 'entry';
  }[]; // 10건까지
  variableBasis: 'budget' | 'average' | 'none';
  error?: 'outOfRange'; // 물은 날짜가 오늘 이전이거나 기간 끝 뒤
};
```

### 현금흐름 화면의 입구

화면 우하단에 [말랑이에게 계획 말하기] FAB(`AssistantFab`, `forecast-ask-assistant`)를 띄우고 말랑이 대화로 보낸다.
목록이 길어도 늘 보이고, 아래로 스크롤하면 문구를 접어 얼굴만 남긴다. `CashbookFab`이 경로로 나눠 그리고, 본문 아래 여백을 두어 마지막 항목을 가리지 않는다.
말랑이에서 ←를 누르면 현금흐름으로 돌아온다(앱 안 이동 기록).

### E2E (`e2e/specs/assistant-forecast.spec.ts`, 목 신호)

| 메시지 신호               | 목 동작                                |
| ------------------------- | -------------------------------------- |
| `M월 D일` + 금액 + "계획" | `setPlan` add (들어와·수입이면 income) |
| "○○ 계획" + 금액 + "바꿔" | `setPlan` update (금액)                |
| "○○ 계획 지워"            | `setPlan` remove                       |
| "잔액" + 금액 + "맞춰"    | `setBalance`                           |
| "남아?" / "잔액 얼마"     | `read_forecast` (`M월 말`이면 month)   |

1. 계획 추가: 말하면 카드(반영 전/후 끝 잔액이 다르다) → [넣기] → 예측 문서 저장 → 현금흐름 화면 목록에 보인다
2. 계획 금액 수정: 심어 둔 계획 → 카드 → [바꾸기] → 금액이 바뀐다
3. 계획 삭제: 심어 둔 계획 → 카드 → [지우기] → 문서가 없다
4. 없는 계획을 지우라고 하면 카드 없이 "못 찾았어요"
5. 지난 날짜 계획은 카드 없이 거절
6. 실제 잔액 저장: 카드 → [저장] → `balanceAnchor.amount` 저장
7. 잔액을 물으면 계산한 금액으로 답하고 "자세히 보기"가 현금흐름으로 간다
8. 현금흐름 화면의 [말랑이에게 계획 말하기]로 말랑이에 가고, ←로 돌아온다
