# AI 기능 명세

## 개요

UANDI에 3가지 AI 기능을 추가한다. 모두 **OpenAI API**를 사용하며,
Next.js API Route를 통해 서버 사이드에서 호출한다 (API 키 보호).

---

## 공통 아키텍처

```
[클라이언트] → [Next.js API Route] → [OpenAI API]
                    │
                    └── API 키는 서버 환경변수 (OPENAI_API_KEY)
```

### API Route 구조

```
apps/web/src/app/api/ai/
├── parse-entry/route.ts      # 자연어 가계부 파싱
├── suggest-tags/route.ts     # 사진 자동 태깅
├── analyze-spending/route.ts # 지출 패턴 분석
└── analyze-category/route.ts # 카테고리 하나 심층 분석 (대시보드 중위값 카드 드릴다운)
```

### 공통 규칙

- 모든 API Route는 `POST` 메서드만 허용
- Firebase Auth 토큰으로 인증 검증 (미인증 시 401)
- 응답은 JSON 형식
- 에러 시 `{ error: string }` 반환
- 일일 사용량 제한: 커플당 50회/일 (Firestore 카운터)

---

## 기능 1: 자연어 가계부 입력 (다건)

### 목적

"점심 김치찌개 9000원, 어제 택시 15000원, 월급 350만원" 같은 자연어 입력,
또는 **영수증 사진 / 카드·계좌 거래 내역 스크린샷**을
**한 번에 여러 건의** 구조화된 가계부 데이터로 변환한다.
항목이 1건이어도 동일하게 배열로 반환되어 UX가 일관된다.

> 거래 내역 목록 스크린샷은 **한 화면 안의 거래 행마다 개별 entry로 추출**한다(영수증 사진처럼 한 장을 1건으로 합치지 않는다).
> 한 달치 사용 내역으로 결산할 수 있도록 한 요청에서 최대 100건까지 추출한다.

### UI 위치

가계부 메인 페이지(`/inner/cashbook/history`) 상단의 **textarea** (여러 줄 입력 허용).
textarea에 📎 버튼으로 영수증/거래내역 스크린샷을 첨부할 수도 있다 (최대 10장).
기존 `+` 버튼(수동 입력)과 병행 사용.

### 입력 → 출력 예시

단건 입력:

| 입력                   | 출력 (entries[0])                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| "점심 김치찌개 9000원" | `{ type: "expense", amount: 9000, category: "식비", description: "김치찌개", date: "오늘" }`   |
| "월급 350만원"         | `{ type: "income", amount: 3500000, category: "정기급여", description: "월급", date: "오늘" }` |

다건 입력:

입력:

```
점심 김치찌개 9000원
어제 택시 15000원
월급 350만원
```

출력:

```ts
{
  entries: [
    {
      type: 'expense',
      amount: 9000,
      category: '식비',
      description: '김치찌개',
      date: '오늘',
      confidence: 0.95,
    },
    {
      type: 'expense',
      amount: 15000,
      category: '교통',
      description: '택시',
      date: '어제',
      confidence: 0.9,
    },
    {
      type: 'income',
      amount: 3500000,
      category: '정기급여',
      description: '월급',
      date: '오늘',
      confidence: 0.95,
    },
  ];
}
```

항목은 **줄바꿈, 쉼표, '그리고' 등**으로 구분된다. 한 번에 최대 100건까지 허용.

### API Route

**`POST /api/ai/parse-entries`**

Request:

```ts
{
  text?: string;          // 사용자 자연어 입력 (여러 줄 가능, max 1000자)
  categories: string[];   // 현재 커플의 카테고리 이름 목록 (매칭용)
  images?: string[];      // 영수증/거래내역 스크린샷 data URL (최대 10장)
  pdfs?: {                // 이용내역서 PDF (최대 3개, 페이지 합계 20 이하)
    name: string;
    pages: string[];      // 클라이언트가 pdf.js로 렌더링한 페이지별 JPEG data URL
  }[];
  // text·images·pdfs 중 최소 하나는 반드시 포함
  categoryHints?: {       // 과거 내역 기반 "설명 → 카테고리" 힌트 (최대 100개)
    description: string;  // 과거 내역 설명 (40자 이내)
    category: string;     // 그 설명에 가장 많이 쓰인 카테고리
  }[];
  allowNewCategories?: boolean; // true면 목록에 맞는 게 없을 때 새 카테고리를 제안해도 된다 (지난 내역 가져오기 전용)
  today?: string;         // 사용자 기기의 오늘 날짜 (YYYY-MM-DD). 파싱의 기준 날짜
}
```

**기준 날짜(today)와 날짜 보정**

- 클라이언트는 기기 로컬 날짜를 `today`로 보낸다. 서버(Vercel)는 UTC라 서버 날짜만 쓰면 한국 시간 0~9시에
  "오늘"이 사용자의 어제가 된다.
- 서버는 `resolveToday()`로 검증한다. 어느 시간대든 로컬 날짜는 서버 날짜와 하루 넘게 차이 날 수 없으므로,
  형식이 틀리거나 ±1일을 벗어난 값은 버리고 서버 날짜를 쓴다. 이 값이 프롬프트의 "오늘"과 날짜 보정의 기준이 된다.
- **연도 없는 날짜**: 카드·계좌 내역은 "12.28"처럼 연도가 없다. 프롬프트는 올해로 보되 **오늘보다 미래가 되면 작년**으로
  하라고 지시한다(연초에 지난해 말 내역을 올리는 경우).
- **후처리 보정**(`normalizeEntryDates`): 허용 범위는 2년 전 ~ 내일. 범위를 벗어난 날짜는 confidence를 0.5 이하로 낮추고
  - 오늘보다 31일 넘게 미래면, 작년 같은 날이 범위 안일 때 그 날짜로 옮긴다(모델이 위 규칙을 놓친 경우의 안전망)
  - 그 외(2년 이전, 31일 이내의 미래, 해석 불가)는 오늘로 바꾼다
- 목(`USE_AI_MOCK`)도 `today`를 기준으로 날짜를 만들고 같은 보정을 거친다. 텍스트 줄에 `YYYY-MM-DD`가 있으면
  모델이 그 날짜를 읽은 것으로 돌려준다(E2E에서 날짜 보정 검증용).

**allowNewCategories (지난 내역 가져오기, `pages/inner/cashbook-import.md`)**

- 기본(false)은 "category는 반드시 제공된 목록에서 선택". true면 **목록에 분명히 맞는 게 없을 때만** 간결한 새
  카테고리 이름(2~6자)을 category에 쓰고, 응답 최상위 `suggestedCategories[]`에 그 카테고리의 메타를 한 번씩 넣는다.
- 제안 메타: `{ name, group: 'income'|'expense', subGroup, icon }`. `subGroup`은 수입이면
  `regular_income|irregular_income`, 지출이면 `fixed_expense|variable_common|variable_personal`.
  `icon`은 서버가 넘긴 아이콘 키 목록(`CATEGORY_ICON_KEYS`, 40개) 중 하나. 모르는 키는 서버가 `tag`로 바꾼다.
- 상한 10개. 목록에 이미 있는 이름(대소문자·공백 무시)과 같은 제안은 서버가 버린다.
- 이미지 여러 장을 병렬로 파싱하므로 제안은 호출별로 모아 **이름 기준으로 합친다**.
- 목(`USE_AI_MOCK`): `allowNewCategories`가 true이고 텍스트에 `반려동물`이 있으면
  `{ name: '반려동물', group: 'expense', subGroup: 'variable_common', icon: 'paw_print' }`를 제안하고,
  해당 줄의 entry category를 `반려동물`로 돌려준다(E2E 결정성).

**categoryHints 생성 규칙 (클라이언트, `useCategoryHints`)**

- 기준점은 **오늘이 아니라 가장 최근 내역의 날짜**다. 그 날짜부터 **3개월 전까지**의 내역을 읽는다.
  (입력이 오래 끊겨 있어도 과거 패턴을 계속 참고하기 위함 — 오늘 기준이면 공백기엔 힌트가 비어 버린다)
- 같은 설명이 여러 번이면 가장 자주 쓰인 카테고리 하나만, 자주 등장한 설명부터 최대 100개.
- 서버는 각 문자열을 정리(제어문자·따옴표 제거, 길이 제한)한 뒤 프롬프트의 "참고용, 우선순위 낮음" 섹션에 넣는다.

**PDF 첨부 (이용내역서)**

- 첨부 버튼 하나로 이미지와 PDF를 함께 받는다(`accept="image/*,application/pdf"`). PDF는 썸네일 대신
  파일 아이콘 + 파일명 + 페이지 수 칩(`AttachmentThumbnail kind="pdf"`)으로 표시한다.
- PDF는 **서버로 보내지 않는다.** 브라우저에서 pdf.js로 열어 페이지마다 JPEG(폭 1400px)로 렌더링한 뒤
  `pdfs[].pages`로 보내고, 서버는 각 페이지를 이미지 1장과 똑같이 처리한다(페이지당 1회 호출).
  이유: (1) 잠긴 PDF를 비밀번호로 열 수 있다 (2) 검증된 이미지 파이프라인 재사용 (3) 서버 PDF 의존성 제거.
- **잠긴 PDF**: 카드사 이용내역서는 대개 생년월일 등으로 잠겨 있다. pdf.js가 비밀번호를 요구하면
  `PdfPasswordSheet`(바텀시트, RHF+Zod)를 띄워 입력받고 다시 연다. 틀리면 같은 시트를 오류 문구와 함께
  다시 띄우고, "이 파일 건너뛰기"를 누르면 그 파일만 제외한다. PDF가 여러 개면 한 파일씩 순서대로 처리한다.
- 상한: 첨부 파일 합계 10개, PDF 파일 3개, PDF 페이지 합계 20(초과 파일은 렌더링 전에 거절),
  파일 10MB, 요청 본문 약 4MB(Vercel 4.5MB 한도 보호 — 넘으면 제출 전에 토스트로 막는다).

**이미지 압축 (클라이언트, `utils/image-compress.ts`)**

- 첨부 이미지는 보내기 전에 JPEG(품질 0.85, 1MB 목표)로 압축한다. 용량이 넘치면 해상도가 아니라 품질을 낮춘다.
- 크기는 **긴 변 1920px 이하 또는 짧은 변 1080px 이하가 되는 지점 중 덜 줄이는 쪽**까지만 줄인다.
  긴 변만 기준으로 삼으면 세로로 긴 스크롤 캡처(1080×6000)가 346×1920이 되어 글자를 읽을 수 없기 때문이다.
  - 일반 사진 3000×4000 → 1440×1920
  - 스크롤 캡처 1080×6000 → 1080×6000 (폭 유지)
- 긴 변 절대 상한은 6000px이다(모델 이미지 입력 한도). 그보다 긴 캡처는 6000px에 맞춰 폭이 함께 줄어든다
  (1080×9000 → 720×6000). 이보다 긴 내역은 나눠 찍거나 PDF를 쓰는 편이 정확하다.

**이미지 다건 처리**

- 이미지는 **1장당 1회 모델 호출**로 분리해 병렬 실행하고 결과를 합친다. 여러 장을 한 호출에 넣으면
  결과가 100건 상한 하나로 묶여 잘리고 행 누락도 잦기 때문이다. 따라서 100건 상한은 **이미지 1장당** 적용된다.
- 텍스트가 함께 오면 첫 이미지 호출에 같이 싣는다.

Response:

```ts
{
  entries: {
    type: CashbookEntryType; // 'income' | 'expense'
    amount: number;
    category: string; // categories 목록에서 가장 적합한 것 선택 (allowNewCategories면 제안 이름일 수 있음)
    description: string;
    date: string; // ISO 8601 (YYYY-MM-DD)
    confidence: number; // 0~1 (파싱 신뢰도)
  }
  []; // 1~100개
  suggestedCategories?: { name: string; group: 'income' | 'expense'; subGroup: string; icon: string }[]; // allowNewCategories일 때만
}
```

### UX 플로우

1. 사용자가 textarea에 자연어 입력 (Shift+Enter 줄바꿈, Enter 전송)
2. API 호출 중 로딩 표시
3. **항상** 미리보기 바텀시트 오픈 (1건이든 N건이든 동일 경로)
4. 미리보기에서 각 항목 확인
   - 카드 탭 → 기존 `EntryForm` 오버레이로 개별 편집
   - 카드 `X` 아이콘 → 해당 항목 삭제
   - `confidence < 0.7` 항목에 경고 표시
5. "N건 모두 추가" → Firestore batch write → 월간 리스트 반영
6. 모든 항목 삭제 시 빈 상태 + 취소 CTA만 표시

### 프롬프트 전략

- 시스템 프롬프트에 카테고리 목록 포함
- OpenAI **Responses API** (`client.responses.parse`) 사용 — Chat Completions 아님
- JSON 출력은 Structured Outputs(strict, `text.format` + `zodTextFormat`)로 스키마 준수 보장. strict 모드는 optional 불가 → 선택 필드는 `nullable`로 선언 후 앱 내부 형태로 변환
- 이미지 입력은 `input_image` + `detail: 'original'` (OCR 정확도용, Responses 전용 값)
- `store: false` — 가계부 원문·이미지를 OpenAI 측에 저장하지 않음
- 오늘 날짜를 컨텍스트로 전달
- 항목 구분자(줄바꿈/쉼표/그리고) 지침 명시
- 이미지: **단일 영수증은 1건**으로, **카드/계좌 거래 내역 목록 스크린샷은 각 거래 행을 개별 건**으로 추출 (합계·잔액·취소거래 행은 제외)
- 모델: **`gpt-5.6-luna`** (vision 지원 추론 모델, `reasoning_effort` 는 `none|low|medium|high|xhigh` 만 지원) — 텍스트·이미지 공통 사용
- 추론 모델이므로 `max_tokens` 대신 `max_completion_tokens: 16000` + `reasoning_effort: 'low'` 사용 (추론 토큰 + 최대 100건 출력 수용)

---

## 기능 2: 사진 자동 태깅

### 목적

사진 업로드 시 이미지를 분석하여 태그를 자동 제안한다.

### UI 위치

사진 업로드 플로우에서 태그 입력 단계에 "AI 태그 제안" 버튼 추가.
제안된 태그는 칩으로 표시, 사용자가 선택/해제 가능.

### API Route

**`POST /api/ai/suggest-tags`**

Request:

```ts
{
  imageUrl: string;         // Firebase Storage URL (업로드 완료 후)
  existingTags: string[];   // 커플이 기존에 사용한 태그 목록 (일관성 유지)
}
```

Response:

```ts
{
  suggestedTags: string[];  // 3~5개 태그 제안
}
```

### UX 플로우

1. 사진 업로드 완료 후 "AI 태그 제안" 버튼 활성화
2. 버튼 클릭 → API 호출 (로딩 스피너)
3. 제안 태그를 선택 가능한 칩으로 표시
4. 사용자가 원하는 태그만 선택 → 기존 태그 입력에 추가
5. 수동 태그 입력도 여전히 가능

### 프롬프트 전략

- Vision 모델 사용 (GPT-4o)
- 기존 태그 목록을 컨텍스트로 전달 → 유사한 태그명 재사용 유도
- 한국어 태그 생성 지시
- 태그는 짧고 구체적으로 (1~3 단어)

---

## 기능 3: 지출 패턴 분석/조언

### 목적

월간 가계부 데이터를 분석하여 지출 패턴 인사이트와 절약 조언을 제공한다.

### UI 위치

가계부 페이지(`/inner/cashbook`) 월간 요약 섹션 하단에 "AI 분석" 버튼 추가.

### API Route

**`POST /api/ai/analyze-spending`**

Request:

```ts
{
  entries: {
    type: CashbookEntryType;
    amount: number;
    category: string;
    date: string;
    description: string;
  }[];
  year: number;
  month: number;
  budget?: {                // 예산이 설정된 경우
    categoryId: string;
    budgetAmount: number;
    category: string;
  }[];
}
```

Response (스트리밍):

```ts
// text/event-stream (SSE)
// 청크 단위로 마크다운 텍스트 전달
```

### 분석 내용

1. **카테고리별 지출 비율** — 어디에 가장 많이 썼는지
2. **예산 대비 분석** — 예산 초과/여유 카테고리
3. **전월 대비 변화** — 증감이 큰 카테고리
4. **절약 팁** — 구체적이고 실행 가능한 조언 1~2개

### UX 플로우

1. 가계부 페이지에서 "AI 분석 보기" 버튼
2. 클릭 → 스트리밍으로 분석 텍스트가 점진적으로 표시
3. 마크다운 렌더링 (리스트, 강조 등)
4. "다시 분석" 버튼으로 재생성 가능

### 프롬프트 전략

- 데이터 요약을 시스템 프롬프트에 포함
- 한국어 응답 지시
- 마크다운 포맷 지시
- 커플 앱 맥락 반영 (공동 지출 vs 개인 지출 구분)

---

## 기능 4: 카테고리 AI 종합 분석

### 목적

대시보드 기간 비교에서 비교하던 카테고리 묶음(고른 게 없으면 범위 전체)을 **하나의 종합 리포트**로 분석한다.
이번 달을 비교 대상(전월·고른 달·평소)과 견줘 묶음 전체의 변화, 그 변화를 이끈 카테고리, 눈에 띄는 내역, 제안을 설명한다.

### UI 위치

`/inner/cashbook/analysis` 페이지 (진입: 대시보드 `PeriodCompareChart`의 "AI 분석" 버튼, 월간 탭 전용). 페이지 진입 시 자동 실행,
"다시 분석"으로 재생성. 상세는 `docs/pages/inner/cashbook-category-analysis.md`.

### API Route

**`POST /api/ai/analyze-category`** — 요청/응답 형식과 프롬프트 섹션은 위 페이지 명세 참고.
응답은 `analyze-spending`과 같은 SSE 스트리밍. 인증·일일 한도·AI 설정(말투/관점)도 동일하게 적용된다.

---

## 환경 변수

```env
# apps/web/.env.local에 추가
OPENAI_API_KEY=sk-...
```

> 이 값은 **서버 사이드 전용** (NEXT*PUBLIC* 접두사 없음).
> 클라이언트에 노출되지 않는다.

---

## 사용량 제한

과도한 API 비용을 방지하기 위해 사용량을 제한한다.

- **일일 제한**: 커플당 50회/일 (모든 AI API 합산)
- **저장 위치**: `couples/{coupleId}/meta/aiUsage`
- **필드**: `{ date: string, count: number }`
- **초과 시**: `{ error: "일일 사용 한도를 초과했습니다" }` (429)

---

## 비용 추정

| 기능               | 모델       | 입력 토큰                      | 출력 토큰 | 건당 비용 (약) |
| ------------------ | ---------- | ------------------------------ | --------- | -------------- |
| 자연어/영수증 파싱 | GPT-5 mini | ~200 (텍스트) / ~수천 (이미지) | ~100~수천 | $0.001~        |
| 사진 태깅          | GPT-4o     | ~1000 (이미지)                 | ~100      | $0.01          |
| 지출 분석          | GPT-4o     | ~500                           | ~500      | $0.01          |

**월 예상**: 커플 1쌍이 매일 사용 시 약 $5~10/월

---

## 테스트 전략

- E2E 테스트에서는 **AI API를 모킹**한다
- API Route 단위 테스트: 프롬프트 구성, 응답 파싱 로직 검증
- 모킹 방식: `.env.test`에 `USE_AI_MOCK=true` 설정 → 고정된 응답 반환
