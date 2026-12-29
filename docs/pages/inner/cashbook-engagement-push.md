# 페이지 명세: 미입력 리마인더 · 주간 요약 푸시

## 목적

기존 푸시(예산 경고, 정기 거래, 콕 찌르기)는 전부 **이미 기록하고 있는 커플**에게만 나간다.
기록이 끊긴 커플에게는 아무 신호도 가지 않아, 한번 멈추면 그대로 이탈한다.

이 문서는 그 빈칸을 메우는 푸시 두 가지를 정의한다.

| 푸시 | 누구에게 | 언제 |
| ---- | -------- | ---- |
| **미입력 리마인더** | 기록이 끊긴 커플 | 마지막 기록 후 3일째, 7일째 저녁 (그 뒤로는 보내지 않는다) |
| **주간 요약** | 이번 주에 기록한 커플 | 일요일 저녁 |

`cashbook-notifications.md`의 후속 사이클 「주간 마감 요약 알림」「장기 미입력 리마인더」를 구현한다.

---

## 사용자 스토리

- 커플로서, 며칠 기록을 놓쳤을 때 가볍게 알려주면 밀린 것만 적고 다시 이어가고 싶다.
- 커플로서, 리마인더가 매일 오면 피곤하다. 두 번쯤 알려주고도 안 쓰면 조용히 있어 주면 좋겠다.
- 커플로서, 일요일 저녁에 이번 주에 얼마 썼는지 한 줄로 받아보고 싶다.
- 커플로서, 둘 다 부담스러우면 각각 끌 수 있어야 한다.

---

## 「마지막 기록일」 추적

리마인더 대상을 찾으려고 내역 컬렉션을 훑지 않는다(전체 스캔 금지). 커플 문서에 요약 필드 하나를 둔다.

```ts
// couples/{coupleId}
lastRecordedOn?: string; // 'YYYY-MM-DD' (Asia/Seoul) — 마지막으로 내역을 추가한 날
```

- `couples/{coupleId}/cashbookEntries` 문서가 **생성될 때** Cloud Functions(`onCashbookEntryCreated`)가 갱신한다.
- 기준은 내역의 `date`가 아니라 **추가한 시각의 서울 날짜**다. 지난주 지출을 오늘 몰아 적어도 "오늘 기록함"이다.
- 서버가 만든 정기 자동 기록(`autoRecord` 필드가 있는 내역)은 사람이 쓴 게 아니므로 갱신하지 않는다.
- 값이 이미 오늘이면 쓰지 않는다 (가져오기로 수백 건을 한 번에 넣어도 쓰기는 1회).
- 수정·삭제는 반영하지 않는다.

> **백필 없음.** 배포 이후 처음 내역을 추가한 날부터 필드가 생긴다. 배포 시점에 이미 조용한 커플은
> 필드가 없어 대상이 되지 않는다(되돌리기는 어드민 공지 푸시로 따로 한다).

---

## 발송 스케줄

Cloud Functions `engagementPush` — **매일 20:30 (Asia/Seoul)**. 하루를 마치고 기록하기 좋은 시간.

### 1. 주간 요약 (일요일에만)

1. `couples where lastRecordedOn >= 이번 주 월요일` — 이번 주에 한 번이라도 기록한 커플.
2. 커플마다 `date`가 이번 주 월요일 00:00 ~ 일요일 24:00(Asia/Seoul)인 내역을 읽어 합산한다.
   - 지출 합계, 지출 건수, 가장 많이 쓴 카테고리(금액 합 기준).
   - 정기 자동 기록도 실제 지출이므로 포함한다.
   - 저축·투자 카테고리(`subGroup === 'saving'`) 내역은 뺀다 (`cashbook-saving.md`).
3. **이번 주 지출이 0건이면 보내지 않는다** (지난달 내역만 몰아 적은 경우 등).
4. `weeklySummary.enabled !== false`이고 FCM 토큰이 있는 멤버에게 발송.

### 2. 미입력 리마인더 (매일)

1. 단계별로 `couples where lastRecordedOn == 오늘 − N일` (N = 3, 7).
2. `inactivityReminder.enabled !== false`이고 FCM 토큰이 있는 멤버에게 발송.
3. 7일째 이후로는 다시 기록할 때까지 보내지 않는다.
4. 일요일에 주간 요약을 보낸 커플에게는 같은 날 리마인더를 보내지 않는다(하루 한 통).

> 예: 월요일에 마지막으로 기록 → 목요일 20:30 「3일째」, 다음 주 월요일 20:30 「일주일째」, 이후 침묵.
> 그 사이 한 건이라도 추가하면 `lastRecordedOn`이 바뀌어 처음부터 다시 센다.

### 멱등성

`couples/{coupleId}/meta/engagementPushes`

```ts
{
  lastReminderOn?: string;   // 리마인더를 보낸 날 'YYYY-MM-DD'
  lastSummaryWeek?: string;  // 주간 요약을 보낸 주의 월요일 'YYYY-MM-DD'
  updatedAt: Timestamp;
}
```

같은 날(같은 주) 함수가 다시 돌아도 이미 보낸 커플은 건너뛴다.

---

## 푸시 메시지

제목은 모두 앱 이름(`말랑 가계부` / `Malang Budget`). 언어는 받는 사람의 `users/{uid}.locale`(`docs/10-i18n.md`).

| 종류 | 한국어 | English |
| ---- | ------ | ------- |
| 리마인더 3일째 | 가계부를 3일째 쉬고 있어요. 그동안 쓴 것만 가볍게 적어볼까요? ✍️ | It's been 3 days since your last entry. Jot down what you spent? ✍️ |
| 리마인더 7일째 | 일주일째 기록이 없어요. 큰 지출 몇 개만 적어도 이번 달 흐름이 보여요 🌱 | No entries for a week. Even a few big ones keep this month in view 🌱 |
| 주간 요약 | 이번 주에 12건, 128,400원 썼어요. 가장 많이 쓴 곳: 식비 📊 | This week: $128.40 spent across 12 entries. Top category: Food 📊 |

- 금액 표기는 다른 푸시와 같은 규칙(`formatPushAmount`, 커플 통화).
- 영어 건수는 1건일 때 `1 entry`.
- 카테고리 이름 뒤에는 조사를 붙이지 않는다(받침에 따라 예요/이에요가 갈린다).
- 최다 카테고리를 못 고르면(이름 없는 내역뿐) 뒤 문장을 뺀다.

### 클릭 시 동작

| 종류 | `click_action` | `data.kind` |
| ---- | -------------- | ----------- |
| 리마인더 | `/inner/cashbook/history?quickAdd=1` — 내역 추가 시트가 바로 열린다 | `inactivityReminder` |
| 주간 요약 | `/inner/cashbook` | `weeklySummary` |

---

## 알림 설정 UI

경로: `/inner/cashbook/history/weekly/notifications` (`NotificationSettingsForm`)

맨 위 「기록 알림」 섹션을 아래 두 토글로 바꾼다.

```
기록 알림
  기록 리마인더                           [ on ]
  3일, 7일째 기록이 없으면 저녁에 한 번씩 알려드려요.
  주간 요약                               [ on ]
  일요일 저녁에 이번 주 지출을 한 줄로 정리해드려요.
```

- 둘 다 **기본 켜짐**. 설정 문서에 필드가 없으면 켜진 것으로 본다(기존 유저 호환).
- `data-testid`: `inactivity-reminder-switch`, `weekly-summary-switch`.

### 기존 「기록 알림」(시간·요일) 제거

`recordReminder`(`enabled`/`time`/`days`)는 화면과 저장만 있고 **발송 구현이 없던 설정**이다.
켜도 알림이 오지 않으므로 화면에서 뺀다.

- 시간·요일 UI와 `record-reminder-switch`를 제거한다.
- 이미 저장된 `recordReminder` 값은 지우지 않는다(읽지도 않는다). 타입에는 레거시 optional 필드로 남긴다.
- 푸시 토큰 등록 조건은 "푸시 토글 중 하나라도 켜져 있으면"으로 바꾼다.

---

## 데이터 모델

```ts
type NotificationSettings = {
  // ...기존 필드
  /** @deprecated 발송 구현이 없던 설정. 2026-12 화면에서 제거. 기존 문서에만 남아 있다 */
  recordReminder?: { enabled: boolean; time: string; days: number[] };
  // 미입력 리마인더(3·7일째). 미지정 시 true
  inactivityReminder?: { enabled: boolean };
  // 일요일 저녁 주간 요약. 미지정 시 true
  weeklySummary?: { enabled: boolean };
};

type Couple = {
  // ...기존 필드
  /** 마지막으로 가계부 내역을 추가한 날 'YYYY-MM-DD'(Asia/Seoul). Cloud Functions만 쓴다 */
  lastRecordedOn?: string;
};
```

---

## 구현 위치

### Cloud Functions

- `functions/src/notifications/engagement-core.ts` — 순수 함수(날짜 계산, 주간 합산, 문구). `firebase-*` import 금지
- `functions/src/notifications/engagementPush.ts` — `engagementPush`(onSchedule) + `markCoupleRecorded`
- `functions/src/notifications/budgetAlert.ts` — `onCashbookEntryCreated` 맨 앞에서 `markCoupleRecorded` 호출
  (같은 문서 생성에 트리거를 하나 더 두지 않는다 — 호출 수 절약)
- `functions/src/index.ts` — `engagementPush` export

### 클라이언트

- `apps/web/src/components/cashbook/NotificationSettingsForm.tsx`
- `apps/web/src/app/[locale]/inner/cashbook/(standalone)/history/weekly/notifications/page.tsx`
- `apps/web/src/services/notification-settings.ts`, `apps/web/src/hooks/useNotificationSettings.ts`
- `apps/web/src/types/index.ts`, `apps/web/messages/{ko,en}/cashbook.json`

---

## 테스트

### 단위 테스트 (`functions/test/engagement-core.test.mjs`)

- `recordedOnAfterEntry`: 새 날짜면 그 날짜, 이미 오늘이면 `null`, 자동 기록이면 `null`, 서울 자정 경계
- `reminderLookupDates`: 오늘 기준 3일 전·7일 전 날짜
- `isSummaryDay` / `summaryWeekRange`: 일요일만 true, 월요일 00:00 ~ 다음 월요일 00:00(서울)
- `summarizeWeek`: 지출만 합산, 최다 카테고리, 수입만 있으면 0건, 저축·투자는 제외
- `buildReminderBody` / `buildSummaryBody`: ko·en 문구, 0건이면 `null`

### E2E (`apps/web/e2e/specs/cashbook-weekly-notifications.spec.ts`)

- 설정이 없으면 기록 리마인더·주간 요약 토글이 켜진 채로 보인다
- 예전에 「기록 알림」을 켜 둔 문서여도 시간·요일 선택이 더 이상 보이지 않는다
- 두 토글을 끄고 저장하면 새로고침 후에도 꺼져 있다
- 기존 설정 문서(새 필드 없음, 예산 경고 꺼짐)를 불러오면 새 토글은 켜짐, 예산 경고는 꺼짐
- 주간 요약만 꺼 둔 문서를 불러오면 그 토글만 꺼져 있다

> 발송 함수 자체는 E2E(에뮬레이터: auth·firestore·storage)에서 돌지 않는다. 대상 선정·문구는 단위 테스트로 고정한다.

---

## 배포

- 웹(설정 화면): `main` 머지 시 Vercel 자동 배포
- Cloud Functions: **수동 배포 필요** — `firebase deploy --only functions --project uandi-55ee4`
- Firestore 인덱스: 단일 필드(`lastRecordedOn`) 자동 인덱스만 쓴다. 추가 설정 없음

---

## 이번 범위 밖

- 지난주 대비 증감 비교
- 리마인더 시간·요일 사용자 지정
- 배포 시점에 이미 조용한 커플 백필
