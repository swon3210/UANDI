# 페이지 명세: 가계부 알림 (예산 초과 경고)

## 목적

사용자가 가계부에 거래를 추가할 때 카테고리별/월별 예산 임계값에 도달하면 즉시 알림을 받게 한다. 커플 앱 특성상 **상대방의 거래로 인한 초과**도 빠르게 인지할 수 있어야 한다.

본 문서는 알림 시스템 전반의 첫 사이클로 **예산 초과 경고**만을 다룬다. 정기지출/수입 체크 팝업, 주간 마감 요약, 이상 거래 감지 등은 후속 사이클로 분리한다.

---

## 사용자 스토리

- 커플로서, 카테고리 예산의 80%에 도달하면 즉시 알림을 받아 남은 한 달 지출을 조절하고 싶다.
- 커플로서, 월 전체 지출 예산을 초과하면 빨간 경고를 보고 싶다.
- 커플로서, 파트너가 큰 지출을 추가해 예산을 초과시켰을 때 내 화면에서도 즉시 알 수 있어야 한다.
- 커플로서, 한 번 본 경고는 dismiss할 수 있되 다음 임계값(예: 100% → 120%) 진입 시 다시 보고 싶다.
- 커플로서, 알림이 부담스러우면 설정에서 끌 수 있어야 한다.

---

## 임계값 단계화

| 비율 (`actual / budget`) | 단계 | 색상 토큰 | 이모지 | 의미 |
|--------------------------|------|----------|--------|------|
| `< 80%` | safe | `--income` | 🟢 | 안정 — 알림 없음 |
| `≥ 80% & < 100%` | warn80 | `--warning` | 🟡 | 주의 — 예산 소진 임박 |
| `≥ 100% & < 120%` | over100 | `--expense` | 🔴 | 초과 — 예산을 넘음 |
| `≥ 120%` | over120 | `--expense` (강조) | 🚨 | 위험 — 예산을 크게 초과 |

> 예산 안정/경고/긴급 색상 체계(`useMonthlyBudget.getBudgetStatus`)와 일치시키되, 알림용으로 120% 단계를 추가한다.
>
> 이 표와 아래 「새 임계값 진입」은 **화면(토스트·배너)** 기준이다. 푸시는 80%·100% 두 단계만 쓰고 한 달에 단계별로
> 한 번만 보낸다 — 「푸시 알림 (FCM)」 참고.

### 체크 대상

알림은 두 레벨에서 독립적으로 평가한다:

1. **카테고리별 예산** — `MonthlyBudgetItem`의 각 카테고리별 `budgetAmount` 대비 해당 카테고리 누적 지출
2. **월 전체 지출 예산** — 전 카테고리 `budgetAmount` 합계 대비 전체 지출 합계 (`MonthlyOverview.expenseBudget` vs `expenseActual`)

수입과 저축·투자(`saving`)는 알림 대상이 아니다. 월 전체 판정에서도 저축·투자의 예산과 금액을 양쪽 다 뺀다 (`cashbook-saving.md`).

### 새 임계값 진입(transition)이란?

- 거래 직전 임계값이 `safe`였다가 거래 후 `warn80` 이상이 되면 → 새 진입
- `warn80` → `over100` → 새 진입
- `over100` → `over120` → 새 진입
- 같은 단계 내 추가 지출 → **새 진입 아님** (알림 X)
- 단계가 낮아지는 경우(거래 삭제로 인한) → **알림 X**

---

## UI 구성

### 1. 거래 추가 직후 Sonner 토스트 (일회성, 본인 한정)

거래 추가 mutation의 `onSuccess`에서 새 임계값 진입 여부를 판단하고, 진입한 항목에 대해서만 토스트를 띄운다.

| 단계 | 토스트 메시지 예 | 아이콘 |
|------|------------------|--------|
| warn80 (카테고리) | `이번 달 식비가 예산의 80%를 넘었어요` | 🟡 |
| over100 (카테고리) | `이번 달 식비가 예산을 넘었어요` | 🔴 |
| over120 (카테고리) | `식비가 예산보다 20% 이상 초과됐어요` | 🚨 |
| warn80 (월 전체) | `이번 달 전체 지출이 예산의 80%를 넘었어요` | 🟡 |
| over100 (월 전체) | `이번 달 전체 지출이 예산을 넘었어요` | 🔴 |
| over120 (월 전체) | `이번 달 전체 지출이 예산보다 20% 이상 초과됐어요` | 🚨 |

토스트는 본인 액션 한정 — 파트너의 거래 추가로 인해서는 토스트가 뜨지 않는다 (지속 노출 배너로 처리).

### 2. 가계부 페이지 상단 배너 (지속 노출, 양쪽 모두 표시)

가계부 내역 페이지 상단에 활성 경고 배너를 마운트한다.

마운트 위치: `apps/web/src/app/[locale]/inner/cashbook/(main)/history/layout.tsx` — 내역 페이지(`/inner/cashbook/history`) 레이아웃. (주간/월간 탭 페이지는 제거됨)

```
┌──────────────────────────────┐
│  🚨 이번 달 식비가 예산보다 20%   │
│  이상 초과됐어요              [×]│
├──────────────────────────────┤
│  🔴 사회생활(나) 예산을 넘었어요  [×]│
├──────────────────────────────┤
│  🟡 전체 지출이 예산의 80%를      │
│  넘었어요                  [×]│
└──────────────────────────────┘
```

규칙:
- 현재 활성 경고(임계값 진입 + dismiss 안 됨)만 표시
- 활성 경고가 없으면 컴포넌트 자체 렌더링 X (`null`)
- 카테고리별로 한 줄, 월 전체는 별도 라인
- 가장 높은 임계값(over120 → over100 → warn80) 순으로 정렬
- dismiss(×) 클릭 시 해당 항목만 사라짐
- 페이지 진입/리프레시 시 dismiss 상태 유지(localStorage)

### 3. 알림 설정 UI

기존 `NotificationSettingsForm`(이미 구현됨)을 활용한다.

- 경로: `/inner/cashbook/history/weekly/notifications`
- `budgetWarning.enabled = false`이면 토스트와 배너 모두 표시하지 않음
- 푸시 알림도 발송하지 않음
- 맨 위 「기록 알림」: 미입력 리마인더·주간 요약 토글(`cashbook-engagement-push.md`)
- 맨 아래 「공지 알림」(`announcement.enabled`, 기본 켜짐): 끄면 어드민 공지 푸시를 받지 않는다(`docs/pages/10-announcement-push.md`)

---

## dismiss 정책

`useLocalStorage`로 dismiss 상태를 관리한다.

```ts
key: `budget-alert-dismissed::{coupleId}::{yyyy-mm}::{categoryIdOrTotal}::{threshold}`
value: boolean
```

- `categoryIdOrTotal`: 카테고리 알림은 `categoryId`, 월 전체 알림은 `total`
- `threshold`: `'warn80' | 'over100' | 'over120'`

**자동 재노출 케이스**:
- `over100`을 dismiss했더라도 거래가 추가되어 `over120` 단계 진입 시 → key가 다르므로 자동으로 다시 보임
- 다음 달이 되면 `yyyy-mm` 부분이 달라져 모든 dismiss 상태 자연 리셋

**dismiss되지 않는 케이스**:
- 토스트는 항상 일회성이므로 dismiss 개념 없음 (Sonner 자체 자동 닫힘)

---

## 커플 실시간 동기화

- `useCashbookEntries`가 Firestore `onSnapshot` 실시간 구독으로 동작해야 함 (현재 미확인 — 확인 후 필요 시 변경)
- 파트너가 거래 추가 시:
  - 본인 화면의 배너에 새 활성 경고가 자동 추가됨
  - 본인 화면에 토스트는 뜨지 않음 (본인 액션이 아니므로)
  - 푸시 알림은 받음 (앱이 백그라운드/닫혀있을 수 있으므로)

---

## 푸시 알림 (FCM)

`couples/{coupleId}/cashbookEntries` 문서가 생성될 때 Cloud Functions(`onCashbookEntryCreated`)가 평가한다.
화면의 토스트·배너와는 규칙이 다르다 — 푸시는 **덜 자주, 한 번만** 간다.

### 발송 정책

1. **단계는 80%(`warn80`)와 100%(`over100`) 둘뿐이다.** 120% 푸시는 없다(배너·토스트의 `over120`은 화면 전용).
2. **범위마다 한 달에 단계별로 한 번.** 범위는 카테고리 각각과 월 전체(`total`)다. 그 달에 그 단계를 처음 넘을 때만
   보내고, 이미 알린 단계는 같은 달에 다시 보내지 않는다.
   - 같은 단계에서 지출을 더 추가해도 보내지 않는다.
   - 80%를 알린 뒤 100%를 넘으면 한 번 더 보낸다. 80%를 건너뛰고 바로 100%를 넘으면 100% 알림만 한 번 간다.
   - 내역을 나누거나(`cashbook-split.md`), 지웠다 다시 넣거나, 한꺼번에 여러 건을 추가해도 다시 보내지 않는다.
   - **지출을 지워 단계가 내려갔다가 다시 넘어도 같은 달에는 다시 알리지 않는다.** 발송 기록은 내려가지 않는다.
   - 달이 바뀌면(내역의 `date` 기준 연·월, **한국 시간**) 기록이 새로 시작된다.
3. **지출 한 건당 푸시는 최대 한 건.** 새 지출이 건드리는 범위 — 그 카테고리, (자식이면) 부모 카테고리, 월 전체 —
   중 새로 알릴 것이 여러 개면 한 건으로 합친다. 가장 심한 것(단계 높은 순 → 소진율 높은 순)을 문장으로 쓰고
   나머지는 "외 N개"로 줄인다.
   - 그 지출과 무관한 카테고리는 이미 한도를 넘었더라도 끼우지 않는다.
4. **받는 사람은 커플 두 사람 모두.** 지출을 추가한 본인에게는 본문 앞에 `[내 지출]`(영어 `[My spending]`)을 붙인다.
   각자 `NotificationSettings.budgetWarning.enabled === false`이면 그 사람에게는 보내지 않는다.

> 예: 식비 예산 10만 원. 7만 → 8.2만(🟡 푸시) → 8.5만(없음) → 10.5만(🔴 푸시) → 13만(없음).
> 8.2만짜리 내역을 둘로 나눠도, 지웠다 다시 넣어도 푸시는 없다.

### 발송 기록

before/after 비교만으로는 "이미 알렸는지"를 알 수 없어(나누기·삭제 후 재입력) 상태 문서에 남긴다.

`couples/{coupleId}/meta/budgetAlerts` (Cloud Functions만 쓴다)

```ts
{
  // months['YYYY-MM'][범위 id] = 그 달에 그 범위로 마지막에 알린 단계. 범위 id는 카테고리 id 또는 'total'
  months: { [yearMonth: string]: { [scopeId: string]: 'warn80' | 'over100' } };
  updatedAt: Timestamp;
}
```

- 알릴 범위 판단과 기록 쓰기는 **한 트랜잭션**이다. 일괄 추가로 트리거 여러 개가 동시에 돌아도 같은 단계는 한 번만 나간다.
- 기록을 먼저 남기고 보낸다. 발송이 실패하면 그 단계 알림은 다시 가지 않는다(중복보다 누락을 택했다).
- 걸린 범위가 없는 지출(대부분)은 이 문서를 읽지 않는다.
- 이 방식을 배포하기 전에 이미 한도를 넘은 범위는 기록이 없으므로, 배포 후 그 범위에 지출이 처음 생길 때 한 번 간다.

### 푸시 메시지 형식

제목은 앱 이름(`말랑 가계부` / `Malang Budget`). 언어는 받는 사람의 `users/{uid}.locale`.

| 경우 | 한국어 | English |
|------|--------|---------|
| 카테고리 80% | 이번 달 {카테고리} 예산의 80%를 넘었어요 🟡 | {Category} this month passed 80% of the budget 🟡 |
| 카테고리 100% | 이번 달 {카테고리} 예산을 넘었어요 🔴 | {Category} this month went over budget 🔴 |
| 월 전체 80% | 이번 달 전체 지출이 예산의 80%를 넘었어요 🟡 | This month's total spending passed 80% of the budget 🟡 |
| 월 전체 100% | 이번 달 전체 지출이 예산을 넘었어요 🔴 | This month's total spending went over budget 🔴 |
| 여러 범위 | {가장 심한 것의 문장} (외 N개) | {lead sentence} (+N more) |

- 카테고리 이름 뒤에는 조사를 붙이지 않는다(받침에 따라 이/가가 갈린다).
- `data`: `scopeId`·`threshold`는 맨 앞 범위의 것, `otherCount`는 줄인 개수(문자열), `recipient`는 `self`/`partner`.

### 푸시 클릭 시 동작

- 가계부 대시보드(`/inner/cashbook`)로 이동

### 단위 테스트 (`functions/test/budget-alert-core.test.mjs`)

단계 계산과 "무엇을 보낼지" 판단은 순수 함수(`budget-alert-core.ts`)로 떼어 `cd functions && npm test`로 돌린다.

- 80%를 처음 넘으면 한 번 알리고, 이후 지출에는 알리지 않는다
- 80% 알림 뒤 100%를 넘으면 한 번 더 알린다 / 120%를 넘어도 추가 알림이 없다
- 자식·부모 카테고리와 전체가 동시에 걸려도 푸시는 한 건이다(심한 순, "외 N개")
- 이미 알린 단계에서 내역을 나눠 조각이 생겨도, 지웠다 다시 넣어도 알리지 않는다
- 한꺼번에 여러 건을 추가해도 단계마다 한 번만 알린다
- 달이 바뀌면 다시 알린다

---

## 데이터 모델

### NotificationSettings

`apps/web/src/types/index.ts`에 정의됨.

```ts
type NotificationSettings = {
  coupleId: string;
  userId: string;
  budgetWarning: { enabled: boolean };
  // 어드민 공지 푸시 수신 여부. 미지정 시 true(docs/pages/10-announcement-push.md)
  announcement?: { enabled: boolean };
  // 미입력 리마인더 / 주간 요약. 미지정 시 true(cashbook-engagement-push.md)
  inactivityReminder?: { enabled: boolean };
  weeklySummary?: { enabled: boolean };
  /** @deprecated 발송 구현이 없던 설정. 2026-12 화면에서 제거(cashbook-engagement-push.md) */
  recordReminder?: { enabled: boolean; time: string; days: number[] };
  updatedAt: Timestamp;
};
```

**Firestore 경로**: `users/{userId}/settings/notifications`

### FcmToken (신규)

```ts
type FcmToken = {
  id: string;          // 토큰 자체를 id로 사용 (해시)
  userId: string;
  token: string;       // FCM registration token
  userAgent: string;   // 디바이스 식별용
  platform?: 'web' | 'android' | 'ios'; // 디바이스 플랫폼 (모바일 native에서 발급 시)
  createdAt: Timestamp;
  lastUsedAt: Timestamp;
};
```

**Firestore 경로**: `users/{userId}/fcmTokens/{tokenId}`

> 한 유저가 여러 디바이스/브라우저에서 사용할 수 있으므로 다중 토큰 저장.
> 만료/실패한 토큰은 Cloud Functions에서 자동 정리.
> 웹은 `platform` 필드를 생략(undefined)하고, 모바일 native(Expo)는 `'android'` 또는 `'ios'`로 명시.

---

## 구현 위치

### 클라이언트
- `apps/web/src/components/inner/cashbook/BudgetAlertBanner.tsx` (신규)
- `apps/web/src/hooks/useBudgetAlerts.ts` (신규) — 임계값 계산, dismiss 상태, 토스트 트리거
- `apps/web/src/hooks/useFcmToken.ts` (신규)
- `apps/web/src/hooks/useMonthlyBudget.ts` — `getBudgetThreshold` 함수 추가
- `apps/web/src/hooks/useCashbook.ts` — `useAddEntry` `onSuccess`에서 토스트 트리거
- `apps/web/src/app/[locale]/inner/cashbook/(main)/history/layout.tsx` — 3페이지 공통 레이아웃에 배너 마운트
- `apps/web/public/firebase-messaging-sw.js` (신규)

### Cloud Functions
- `functions/src/notifications/budgetAlert.ts` — `couples/{coupleId}/cashbookEntries/{entryId}` 생성 트리거. 읽기·트랜잭션·발송
- `functions/src/notifications/budget-alert-core.ts` — 순수 함수(단계 계산, 알릴 범위 판단, 문구). `firebase-*` import 금지
- `functions/test/budget-alert-core.test.mjs` — 위 순수 함수 단위 테스트

---

## 관련 문서

- 가계부 대시보드: `02-dashboard.md`
- 카테고리 체계: `04a-cashbook-categories.md`
- 연간 예산 계획: `04b-cashbook-annual-plan.md`
- 미입력 리마인더·주간 요약 푸시: `cashbook-engagement-push.md`

---

## 후속 사이클 (이번 작업 제외)

- **정기거래 체크 팝업**: 정기지출 데이터 모델 신규 정의 후 별도 명세
- ~~**주간 마감 요약 알림**: 일요일 저녁 push~~ → `cashbook-engagement-push.md`로 구현(2026-12)
- **이상 거래 감지**: 평소 평균 대비 큰 지출 입력 시 확인 모달
- ~~**장기 미입력 리마인더**: 3일 이상 거래 없으면 푸시~~ → `cashbook-engagement-push.md`로 구현(2026-12)
