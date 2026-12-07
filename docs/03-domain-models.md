# 도메인 모델 & Firestore 스키마

## 개요

모든 데이터는 **커플(couple)** 단위로 격리됩니다.
`coupleId`가 모든 컬렉션의 최상위 키입니다.

UANDI는 두 공간 구조(`docs/08-spaces.md`)를 따릅니다:

- **우리집** 영역(가계부·갤러리): `couples/{coupleId}/<영역>` — 커플 공동 소유
- **재테크** 영역(환테크·투자·적금): `couples/{coupleId}/sideHustles/{uid}/<영역>` — 본인만 접근, 합산은 `couples/{coupleId}/meta/outerSummary` 경유

`sideHustles/{uid}` 격리는 저장 위치가 아니라 **Firestore 보안 규칙**으로 강제합니다.

---

## Firestore 컬렉션 구조

```
users/{userId}
  └── fcmTokens/{tokenId}
couples/{coupleId}
  ├── folders/{folderId}                  (우리집 — 갤러리)
  ├── photos/{photoId}                    (우리집 — 갤러리)
  ├── cashbookEntries/{entryId}           (우리집 — 가계부)
  ├── cashbookCategories/{categoryId}     (우리집 — 가계부)
  ├── meta/outerSummary                   (재테크 — 커플 합산 요약, v1.1)
  └── sideHustles/{uid}/                  (재테크 — 본인만 접근)
      ├── forexTrades/{tradeId}           (v1.1)
      ├── forexHoldings/{currency}        (v1.1)
      ├── positions/{positionId}          (v1.1)
      └── savings/{accountId}             (v1.1)
feedback/{feedbackId}                     (운영 — 의견 보내기, 클라이언트는 create만)
announcementPushes/{pushId}               (운영 — 공지 푸시 발송 기록, Admin SDK만)
```

> **v1 시점**: 환테크 화면은 차트·전망 표시만 하므로 실제 재테크 컬렉션은 도입되지 않습니다. `meta/outerSummary`와 `sideHustles/*` 컬렉션은 v1.1에서 본격 사용되며, 보안 규칙만 v1에 선제 적용해 둡니다.

---

## TypeScript 타입 정의

> `src/types/index.ts`에 아래 타입을 그대로 정의합니다.

### User

```ts
type User = {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  coupleId: string | null; // 커플 연결 전 null
  createdAt: Timestamp;
  // 앱을 연 플랫폼별 마지막 사용 시각. 기기·플랫폼별 하루 1회 본인이 갱신(어드민 사용자 현황용)
  clientPlatforms?: { web?: Timestamp; android?: Timestamp; ios?: Timestamp };
  // 설정에서 고른 표시 언어. 서버(AI 라우트·푸시)가 읽는 단일 소스. 없으면 쿠키/Accept-Language (docs/10-i18n.md)
  locale?: 'ko' | 'en';
  // 마지막으로 본 공지 id. 없으면 아직 본 적 없음 (docs/pages/09-announcements.md)
  lastSeenAnnouncementId?: string;
};
```

**Firestore 경로**: `users/{uid}`

> FCM 푸시 토큰은 **`users/{uid}/fcmTokens/{tokenId}` sub-collection**으로 별도 저장한다. 디바이스별 토큰을 다중으로 보관하기 위해서이며, 토큰 자체의 SHA-256 해시를 `tokenId`로 사용한다. 스키마는 `docs/pages/04e-cashbook-notifications.md`의 `FcmToken` 타입 참조.

---

### Couple

```ts
type Couple = {
  id: string;
  memberUids: string[]; // 생성 시 1명, 커플 연결 완료 후 2명
  inviteCode?: string; // 현재 유효한 초대 코드(inviteCodes/{code}). 만료·재발급 시 갱신. 구버전 문서엔 없음
  currency?: CurrencyCode; // 가계부 통화('KRW'|'USD'|'EUR'|'JPY'|'GBP'|'CAD'|'AUD'). 없으면 KRW (docs/11-multi-currency.md)
  lastRecordedOn?: string; // 마지막으로 가계부 내역을 추가한 날 'YYYY-MM-DD'(Asia/Seoul). Cloud Functions만 쓴다 (docs/pages/inner/cashbook-engagement-push.md)
  createdAt: Timestamp;
};
```

> **금액 단위**: 가계부의 모든 금액 필드(내역 `amount`, 연간 플랜 `monthlyAmounts`, 정기 일정 `expectedAmount`,
> 현금흐름 시작 잔액 등)는 **커플 통화의 최소 단위 정수**다. KRW·JPY 는 원·엔 그대로, USD 등은 센트($12.50 → 1250).

> **memberUids 상태 변화**: `createCouple()` 직후에는 `[uid]` (1명), 상대방이 합류하면 `[uid1, uid2]` (2명)이 됩니다. 커플 연결 완료 여부는 `memberUids.length === 2`로 판단합니다.

**Firestore 경로**: `couples/{coupleId}`

---

### InviteCode (초대 코드 인덱스)

`couples/*` read는 멤버만 가능하므로, 신규 유저가 코드로 couple을 찾을 수 있도록 별도 최상위 인덱스를 둔다. 문서 id 자체가 6자리 초대 코드.

```ts
type InviteCode = {
  code: string;
  coupleId: string;
  createdBy: string; // 커플 생성자 uid
  createdByName?: string; // 생성자 표시 이름(비정규화). 합류 전 상대는 users/* 를 읽을 수 없어 여기서 보여준다
  expiresAt: Timestamp; // 생성 후 48시간
  consumedBy: string | null; // 합류 시 두 번째 멤버의 uid. null이면 만석 아님
  createdAt: Timestamp;
};
```

**Firestore 경로**: `inviteCodes/{code}` (최상위)

> **보안 모델**: `get`만 허용하고 `list`는 금지 — 6자리 코드를 알아야만 한 건씩 조회 가능. 코드 공간이 36^6 ≈ 21억 이라 브루트포스는 비현실적. coupleId는 자동 생성 20자라 추측 불가하므로 inviteCodes 인덱스가 사실상 합류 자격 증명 역할.

---

### Folder (사진 폴더)

```ts
type Folder = {
  id: string;
  coupleId: string;
  name: string; // 폴더 이름
  createdBy: string; // userId
  createdAt: Timestamp;
  parentFolderId: string | null; // 부모 폴더 id. 루트면 null
  depth: number; // 루트 = 0, 하위로 내려갈수록 +1, 최대 4 (총 5단계)
  path: string[]; // 루트부터 부모까지의 id 배열. 자기 자신 id는 미포함. 루트면 []
};
```

> **커버 이미지**: 별도 필드 없음. 해당 폴더의 가장 최근 사진(`takenAt DESC` 첫 번째)을 자동으로 커버로 사용.

> **중첩 규칙**: 폴더는 다른 폴더의 하위로 만들 수 있다. 최대 5단계(`depth 0~4`)까지 허용.
>
> - 생성 시 `depth = parent.depth + 1`, `path = [...parent.path, parent.id]` 로 계산.
> - `path`는 `array-contains`로 "특정 폴더 및 그 하위 전체"를 한 번에 조회하기 위한 캐시.
> - 삭제는 재귀 삭제(하위 폴더/사진 모두 함께 제거).

**Firestore 경로**: `couples/{coupleId}/folders/{folderId}`

---

### Photo

```ts
type Photo = {
  id: string;
  coupleId: string;
  uploadedBy: string; // userId
  folderId: string; // 반드시 하나의 폴더에 속함
  tags: string[]; // 자유 입력 태그 (빈 배열 허용)
  storageUrl: string; // Firebase Storage 원본 URL
  thumbnailUrl: string | null; // 썸네일 (없으면 원본 사용)
  caption: string; // 빈 문자열 허용
  takenAt: Timestamp; // 사진 촬영일 (사용자 입력 또는 EXIF)
  uploadedAt: Timestamp; // 서버 업로드 시각
  width: number; // 원본 픽셀 너비
  height: number; // 원본 픽셀 높이
};
```

**Firestore 경로**: `couples/{coupleId}/photos/{photoId}`

**Storage 경로**: `couples/{coupleId}/photos/{photoId}/original.{ext}`

---

### CashbookEntry (가계부 항목)

```ts
type CashbookEntry = {
  id: string;
  coupleId: string;
  createdBy: string; // userId
  type: 'income' | 'expense';
  amount: number; // 커플 통화의 최소 단위 정수 (원화면 원 그대로, 달러면 센트)
  category: string; // 카테고리 레이블 (자유 입력 or 프리셋)
  description: string; // 메모 (빈 문자열 허용)
  date: Timestamp; // 거래 발생일 (사용자가 지정)
  createdAt: Timestamp; // 서버 생성 시각
  // 정기 발생 자동 기록(cron)으로 생성된 내역이면 존재. 문서 id는 `recurrence-{categoryId}-{YYYY-MM}`.
  // 내역 카드에 "자동" 배지 (pages/inner/cashbook-recurring-auto-record.md)
  autoRecord?: { categoryId: string; month: string };
  // AI 입력으로 추가됐고 사용자가 카테고리를 바꾸지 않은 내역의 카테고리 출처. 없으면 사용자가 정한 것.
  // 'ai' = AI가 스스로 고름(힌트로 배우지 않음), 'hint' = 과거 내역 힌트와 같은 카테고리(사용자 결정 계승).
  // 카테고리를 바꾸면 지운다 (pages/05-ai-features.md 「힌트는 사용자가 정한 카테고리만 배운다」)
  categorySource?: 'ai' | 'hint';
};
```

**Firestore 경로**: `couples/{coupleId}/cashbookEntries/{entryId}`

---

## CashbookCategory (가계부 카테고리)

> 상세 UX와 프리셋 목록은 `pages/inner/cashbook-categories.md` 참고.

```ts
type CategoryGroup = 'income' | 'expense';

type CategorySubGroup =
  | 'regular_income'
  | 'irregular_income'
  | 'fixed_expense'
  | 'variable_common'
  | 'variable_personal';

type CashbookCategory = {
  id: string;
  coupleId: string;
  group: CategoryGroup;
  subGroup: CategorySubGroup;
  name: string;
  icon: string;
  /** 카테고리 색 (hex). 모든 화면이 이 값을 그대로 쓴다 — `CATEGORY_COLOR_PALETTE` 중 하나 */
  color: string;
  isDefault: boolean;
  sortOrder: number;

  /** 부모 카테고리 id. null이면 본인이 부모(레벨 1). 값이 있으면 자식(레벨 2). */
  parentCategoryId: string | null;

  /** 카테고리 용도 설명. 입력 시 hint로 노출. 빈 문자열 허용. */
  description: string;

  /** 이 카테고리에 해당하는 항목 예시. 입력 시 자동완성 후보 + 시각적 가이드. */
  examples: string[];

  createdAt: Timestamp;
};
```

**Firestore 경로**: `couples/{coupleId}/cashbookCategories/{categoryId}`

### 계층 규칙

- 카테고리 계층은 **부모-자식 2단계까지만** 허용한다. 자식의 자식(레벨 3 이상)은 만들 수 없다.
- 자식 카테고리는 부모의 `group`/`subGroup`을 상속한다. 자식 생성/수정 시 부모와 다른 그룹은 선택 불가.
- 부모 삭제 시 자식도 함께 삭제한다 (재귀 삭제). 진행 전 사용 중인 거래 건수를 확인하는 다이얼로그를 띄운다.
- `parentCategoryId`가 null인 카테고리만 또 다른 자식의 부모가 될 수 있다. (자식을 다시 부모로 만들 수 없음 — 모델 무결성 보호)

### 거래(`CashbookEntry`)의 카테고리 참조

- **결정 (2026-05)**: 거래는 계속 `CashbookEntry.category: string`(이름 기반)을 유지한다. `categoryId` 마이그레이션은 도입하지 않는다.
- 자식 카테고리도 자기 자신의 `name`으로 저장된다.
- **결정 (2026-12)**: 카테고리 `name`은 같은 `group`(수입/지출) 안에서 **유니크**해야 한다 — 구분(`subGroup`)·부모가 달라도 같은 이름을 쓸 수 없다. 거래가 이름만 저장하므로 같은 이름이 둘이면 어느 쪽 거래인지 구분되지 않는다(예전 기본값의 공통 '식비'·각자 '식비' → "식비 (공통)"으로 적어도 "식비 (각자)"로 보이던 버그). 추가·이름 변경 시 폼과 서비스(`DUPLICATE_NAME`)가 함께 막는다. 수입과 지출 사이에서는 같은 이름을 허용한다.
- 기본 카테고리의 각자 쪽은 '개인 식비'·'개인 여가'로 둔다. 이미 만들어진 커플의 겹치는 이름은 `scripts/migrate-category-names.ts`(규칙: `planCategoryNameDedup`)로 푼다 — 공통·상위 쪽이 이름을 지키고 기존 거래도 그쪽에 남는다. 이주 전 데이터에 남은 중복 이름 카테고리는 이름을 바꾸지 않는 수정(아이콘·색 등)은 계속 할 수 있다.
- 통계·예산은 자식 → 부모 롤업으로 합산한다. 자식이 있는 부모를 직접 선택한 거래는 부모 자체 합계로만 계산된다 ("미분류" 처리).
- 자식 카테고리를 삭제해도 해당 자식 이름을 사용하던 기존 거래는 그대로 유지된다 (orphaned 허용).

### 마이그레이션

1. 기존 카테고리 문서에 `parentCategoryId: null`, `description: ''`, `examples: []` 필드를 백필한다.
2. `DEFAULT_CATEGORIES` 프리셋에 권장 `description` / `examples`를 채워둔다 (커플 신규 가입자에 한해 자동 적용).
3. 기존 거래(`CashbookEntry.category`)는 변경 없음.
4. Firestore 보안 규칙은 추가 필드에 영향 없음. 신규 필드는 `string` / `string[]`만 허용하도록 검증 추가.

---

### Nudge (가계부 입력 요청 "콕 찌르기")

> 상세 UX·쿨다운 정책은 `docs/pages/inner/cashbook-nudge.md` 참고.

커플 한쪽이 상대에게 가계부 입력을 요청하는 넛지. 생성 시 Cloud Function이 파트너에게 FCM 푸시를 보낸다.

```ts
type NudgeType = 'record-request';
type NudgeStatus = 'pending' | 'seen' | 'done' | 'dismissed';

type Nudge = {
  id: string;
  coupleId: string;
  fromUid: string; // 보낸 사람
  toUid: string; // 받는 사람 (파트너)
  type: NudgeType;
  message: string; // 프리셋 or 커스텀 (빈 문자열 허용)
  status: NudgeStatus;
  createdAt: Timestamp;
  respondedAt: Timestamp | null;
};
```

**Firestore 경로**: `couples/{coupleId}/nudges/{nudgeId}`

> **쿨다운**: 파트너에게 보낸 `status === 'pending'` 넛지가 이미 있으면 새 요청을 보낼 수 없다(스팸 방지). 클라이언트 가드 + Cloud Function 재확인으로 처리하며, 보안 규칙으로 강제하지 않는다.

---

## 재테크 도메인 (v1.1)

> v1에서는 실제 컬렉션이 도입되지 않습니다. 아래 타입·경로는 v1.1 작업 시작 시점의 기준입니다.
> v1에서는 **보안 규칙만 선제 적용**하여 향후 데이터 도입 시 격리가 즉시 동작하도록 합니다.

### OuterSummary (커플 합산 요약)

재테크 원본 거래는 본인 외에는 접근할 수 없으므로, 커플 대시보드에서 두 사람의 진척을 함께 보기 위한 단일 요약 문서를 유지합니다.

```ts
type OuterSummary = {
  byUser: Record<
    string /* uid */,
    {
      forex?: {
        realizedPnlKrw: number; // 누적 실현 환차익(원)
        unrealizedPnlKrw: number; // 미실현 평가손익(원, 최신 환율 기준)
        updatedAt: Timestamp;
      };
      investment?: {
        totalValueKrw: number; // 보유 종목 평가액 합계
        totalCostKrw: number; // 매입 원가 합계
        updatedAt: Timestamp;
      };
      savings?: {
        totalPrincipalKrw: number; // 적금 원금 합계
        monthlyContributionKrw: number; // 월 납입액 합계
        updatedAt: Timestamp;
      };
    }
  >;
  combined: {
    totalRealizedPnlKrw: number; // 모든 멤버 환테크 실현 손익 합
    totalAssetKrw: number; // forex+investment+savings 총 자산
    updatedAt: Timestamp;
  };
};
```

**Firestore 경로**: `couples/{coupleId}/meta/outerSummary` (단일 문서)

**갱신 규칙**: 원본(`sideHustles/{uid}/*`)이 변경될 때마다 해당 사용자의 `byUser[uid]` 영역과 `combined`를 다시 계산해 머지한다. 클라이언트는 자신의 `byUser[uid]`만 쓸 수 있고, `combined`는 서버 라우트에서만 갱신한다(파트너 값 덮어쓰기 방지).

---

### ForexTrade (외화 거래)

```ts
type ForexTrade = {
  id: string;
  coupleId: string;
  uid: string; // 소유자 (sideHustles/{uid} 경로와 동일)
  currency: 'USD' | 'JPY' | 'EUR' | 'CNY';
  side: 'buy' | 'sell';
  rate: number; // 체결 환율 (1단위당 KRW; JPY는 100엔당)
  amountForeign: number; // 외화 수량
  amountKrw: number; // 원화 환산 금액(수수료 포함)
  feeKrw: number; // 거래 수수료(원)
  memo: string;
  executedAt: Timestamp; // 실제 체결 시점
  createdAt: Timestamp; // 서버 기록 시점
};
```

**Firestore 경로**: `couples/{coupleId}/sideHustles/{uid}/forexTrades/{tradeId}`

---

### ForexHolding (외화 보유 현황)

```ts
type ForexHolding = {
  currency: 'USD' | 'JPY' | 'EUR' | 'CNY';
  coupleId: string;
  uid: string;
  amountForeign: number; // 현재 잔량 (외화)
  averageRateKrw: number; // 평균 매수 환율 (이동평균)
  realizedPnlKrw: number; // 누적 실현 손익(매도 시 적립)
  updatedAt: Timestamp;
};
```

**Firestore 경로**: `couples/{coupleId}/sideHustles/{uid}/forexHoldings/{currency}` (통화별 단일 문서)

> 거래(`ForexTrade`) 생성 시 동일 트랜잭션에서 평균단가법으로 holding을 갱신하고, 그 결과를 `meta/outerSummary.byUser[uid].forex`에 반영한다.

---

### Position (투자 포지션)

```ts
type Position = {
  id: string;
  coupleId: string;
  uid: string;
  symbol: string; // 종목 코드 (예: '005930', 'AAPL')
  market: 'KOSPI' | 'KOSDAQ' | 'NASDAQ' | 'NYSE' | 'OTHER';
  name: string; // 사용자 표기명 (자유 입력)
  quantity: number; // 보유 수량 (소수 허용 — 해외 주식 분수 매수)
  averageCostKrw: number; // 평균 매입 단가(원)
  currentValueKrw: number | null; // 현재 평가액(시세 갱신 시; v1.1 초기는 수동 입력 허용)
  currency: 'KRW' | 'USD'; // 매입 통화
  openedAt: Timestamp;
  updatedAt: Timestamp;
};
```

**Firestore 경로**: `couples/{coupleId}/sideHustles/{uid}/positions/{positionId}`

> v1.1 초기에는 시세 자동 갱신을 다루지 않는다. 평가액은 사용자가 직접 입력하거나 비워 둔다.

---

### SavingsAccount (적금 계좌)

```ts
type SavingsAccount = {
  id: string;
  coupleId: string;
  uid: string;
  name: string; // 계좌 별칭 (예: "신한 정기적금")
  bank: string;
  principalKrw: number; // 현재 원금(원)
  monthlyContributionKrw: number; // 월 납입액
  interestRate: number; // 연이율 (소수, 예: 0.035 = 3.5%)
  startedAt: Timestamp;
  maturesAt: Timestamp; // 만기일
  updatedAt: Timestamp;
};
```

**Firestore 경로**: `couples/{coupleId}/sideHustles/{uid}/savings/{accountId}`

---

## 커뮤니티 (전역 공유 — 커플 격리 예외)

> v1에 도입. 자세한 UX·법적 가드레일은 `docs/pages/community/community-feed.md` 참고.
> 다른 도메인과 달리 **커플 단위로 격리되지 않는다**. 최상위 컬렉션이라는 점이 핵심.

### CommunityPost

```ts
type CommunityPostType = 'user' | 'scraped';
type CommunityPostStatus = 'published' | 'pending' | 'hidden';

type CommunityPost = {
  id: string;
  type: CommunityPostType;
  status: CommunityPostStatus;
  title: string; // user: '' 허용 / scraped: 원문 제목
  body: string; // user: 본문 / scraped: 짧은 발췌(인용 범위)
  createdAt: Timestamp;
  publishedAt: Timestamp | null; // 노출 시각(정렬 키). pending이면 null
  editedAt: Timestamp | null; // 본인 수정 시각. 미수정이면 null('수정됨' 마커 판정)
  reportCount: number; // 트리거로 갱신 (Phase 4)

  // type === 'user'
  author?: {
    uid: string;
    coupleId: string | null; // 비커플 유저에도 열어둘 수 있도록 nullable
    displayName: string; // 작성 시점 프로필명 스냅샷(비정규화 의도)
    photoURL: string | null;
  };
  imageUrl?: string | null; // Storage 업로드 이미지, 최대 1장

  // type === 'scraped'
  source?: {
    siteName: string;
    url: string; // 원문 링크(링크아웃)
    ogImageUrl: string | null; // 원본 URL 그대로 참조, 우리 서버에 복제 금지
    originPublishedAt: Timestamp | null;
    sourceId: string; // 정규화 URL 해시 — 중복 수집 방지 키
  };
};
```

**Firestore 경로**: `communityPosts/{postId}` (최상위)
**신고 경로**: `communityPosts/{postId}/reports/{reporterUid}` — `{ reason: string; createdAt: Timestamp }`. 문서 id == 신고자 uid로 중복 신고 방지.
**관리자 식별 경로**: `admins/{uid}` — 문서 존재 자체가 admin 권한. 본인만 read, write는 콘솔/Admin SDK 전용.
**Storage 경로(유저 이미지)**: `communityImages/{uid}/{postId}.{ext}`

> **비정규화 의도**: `author.displayName`을 글에 스냅샷으로 저장한다. 피드 1페이지당 N번의 프로필 조회를 피하기 위함이며, 닉네임 편집 기능 추가 시 본인 글을 배치 갱신하는 방식으로 전파한다.

### CommunitySource

크롤러(스케줄/수동)가 수집할 RSS/공식 피드 소스. 어드민이 `/community/admin`의 "소스 관리" 탭에서 관리한다.

```ts
type CommunitySource = {
  id: string;
  siteName: string; // 출처 표시명 (scraped 글 source.siteName으로 사용)
  feedUrl: string; // RSS/Atom 피드 URL
  enabled: boolean; // false면 크롤 스킵
  createdAt: Timestamp;
  lastCrawledAt: Timestamp | null; // 마지막 수집 시각 (운영 가시성)
  lastError: string | null; // 마지막 크롤 에러 메시지 (운영 가시성)
};
```

**Firestore 경로**: `communitySources/{sourceId}` (최상위, 전역)
**관리**: read는 admin만(소스 관리 UI 가드용), write는 클라이언트 전면 차단 — 추가/수정/삭제는 `/api/community/sources`(verifyAdmin) 서버 라우트에서 Admin SDK로만. 크롤 수집 시 `lastCrawledAt`/`lastError` 갱신도 서버(`runCrawl`)만.

> **법적 가드레일**: 크롤은 RSS/공식 피드의 **메타데이터(제목·링크·발췌·OG이미지 URL)만** 저장한다. 원문 본문 전문/이미지를 복제·재호스팅하지 않으며 클릭 시 원문으로 링크아웃한다. 중복 수집은 정규화 URL 해시(`scraped-{hash}`를 문서 id로 사용)로 방지한다.

---

## 의견 보내기 (운영 데이터 — 커플 격리 예외)

사용자가 보낸 피드백·버그 제보. 최상위 `feedback/{feedbackId}`에 저장하고, 클라이언트는 **생성만** 한다.
조회·상태 변경은 어드민 API(Admin SDK)만 한다. 화면·필드 상세는 `docs/pages/07-feedback.md`.

### Feedback

```ts
type FeedbackType = 'bug' | 'idea' | 'other';
type FeedbackStatus = 'new' | 'checked' | 'resolved';

type Feedback = {
  id: string;
  uid: string;
  coupleId: string | null;
  type: FeedbackType;
  content: string; // 10~2000자
  contactEmail: string | null;
  screenshotPaths: string[]; // Storage feedback/{uid}/{feedbackId}-{n}.{ext}. 최대 10장, 없으면 []
  screenshotPath?: string | null; // 1장만 받던 시절의 옛 문서에만 있다(새로 쓰지 않음)
  context: {
    platform: 'web' | 'android' | 'ios';
    userAgent: string;
    appVersion: string | null;
    previousPath: string | null;
    viewport: string;
  };
  status: FeedbackStatus; // 생성 시 항상 'new'
  createdAt: Timestamp;
  statusUpdatedAt: Timestamp | null;
};
```

---

## 공지 푸시 발송 기록 (운영 데이터)

어드민이 공지사항을 골라 사용자에게 보낸 푸시 기록. 클라이언트 규칙이 없어 기본 거부되고 Admin SDK만 읽고 쓴다.
같은 공지를 같은 사용자에게 다시 보내지 않는 데 `sentUids`를 쓴다. 상세는 `docs/pages/10-announcement-push.md`.

```ts
type AnnouncementPush = {
  id: string;
  announcementId: string;
  targetUids: string[];
  sentUids: string[]; // 토큰 1개 이상 성공한 사용자
  optedOutCount: number;
  noTokenCount: number;
  alreadySentCount: number;
  successCount: number; // 기기 기준
  failureCount: number;
  sentByEmail: string;
  createdAt: Timestamp;
};
```

---

## Firestore 보안 규칙 명세

> 실제 rules 파일 작성 시 이 명세를 기반으로 합니다.

| 컬렉션                                    | 읽기                                                                                                                                                                                                                    | 쓰기                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users/{uid}`                             | 본인 + 같은 커플 멤버(상대 문서의 coupleId가 내 커플일 때)                                                                                                                                                              | create/delete 본인만. update는 본인만 + **연결된 `coupleId`를 null로 되돌리거나 지우는 변경 금지**(2026-11 덮어쓰기 사고 재발 방지, 커플 해제 기능 없음). 하위 컬렉션(`fcmTokens` 등)은 본인만                                                                                                                                                                                                                          |
| `couples/{coupleId}`                      | memberUids에 포함된 유저                                                                                                                                                                                                | memberUids 본인 또는 self-join(size 1→2, memberUids만 변경, 본인 추가)                                                                                                                                                                                                                                                                                                                                                  |
| `inviteCodes/{code}`                      | 로그인 유저, **get만 허용 (list 금지)** — 코드를 알아야 read 가능                                                                                                                                                       | create: 본인이 createdBy. update: consumedBy를 null→본인 uid로 한 번만 (createdBy ≠ 본인). delete: createdBy 본인만                                                                                                                                                                                                                                                                                                     |
| `couples/{coupleId}/folders/*`            | 같은 커플 멤버                                                                                                                                                                                                          | 같은 커플 멤버                                                                                                                                                                                                                                                                                                                                                                                                          |
| `couples/{coupleId}/photos/*`             | 같은 커플 멤버                                                                                                                                                                                                          | 같은 커플 멤버                                                                                                                                                                                                                                                                                                                                                                                                          |
| `couples/{coupleId}/cashbookEntries/*`    | 같은 커플 멤버                                                                                                                                                                                                          | 같은 커플 멤버                                                                                                                                                                                                                                                                                                                                                                                                          |
| `couples/{coupleId}/cashbookCategories/*` | 같은 커플 멤버                                                                                                                                                                                                          | 같은 커플 멤버                                                                                                                                                                                                                                                                                                                                                                                                          |
| `couples/{coupleId}/nudges/*`             | 같은 커플 멤버                                                                                                                                                                                                          | create: 커플 멤버 & `fromUid == auth.uid` & `toUid != fromUid` & `type=='record-request'` & `status=='pending'`. update: 커플 멤버 & 변경 키 `status`/`respondedAt`만. delete: 금지                                                                                                                                                                                                                                     |
| `couples/{coupleId}/meta/outerSummary`    | 같은 커플 멤버                                                                                                                                                                                                          | 본인의 `byUser[uid]` 영역만 변경 가능 (`combined`는 서버 라우트에서만 갱신)                                                                                                                                                                                                                                                                                                                                             |
| `couples/{coupleId}/sideHustles/{uid}/**` | `uid == request.auth.uid` (본인만)                                                                                                                                                                                      | `uid == request.auth.uid` (본인만)                                                                                                                                                                                                                                                                                                                                                                                      |
| `communityPosts/{postId}` _(전역)_        | 로그인 유저 + `status == 'published'`만 (목록 쿼리는 반드시 `where('status','==','published')` 포함). admin은 pending/hidden read를 클라이언트에서 직접 못 함 — `/api/community/admin/posts`(서버측 Admin SDK)로 받는다 | **생성** user 글만 본인 작성(`type='user' + status='published' + reportCount=0 + source 없음`). **삭제** 본인만. **update**는 본인 글에 한해 변경 키를 `body`/`imageUrl`/`editedAt`로만 한정(`diff().affectedKeys().hasOnly(...)` — `status`/`reportCount`/`author`/`type`/시각 변조 차단). 상태 변경(승인/숨김/유지)은 `/api/community/moderate` 서버 라우트(verifyAdmin)에서만. scraped 생성은 영구적으로 Admin SDK만 |
| `communityPosts/{postId}/reports/{uid}`   | 클라이언트 read 불가(누적은 `reportCount`로만 노출)                                                                                                                                                                     | `create` 본인 uid 문서만(중복 신고는 같은 doc — rule이 update를 deny). update/delete는 차단                                                                                                                                                                                                                                                                                                                             |
| `admins/{uid}`                            | 본인 uid 문서만(가드용)                                                                                                                                                                                                 | 콘솔/Admin SDK만                                                                                                                                                                                                                                                                                                                                                                                                        |
| `communitySources/{id}` _(전역)_          | admin만(`admins/{uid}` 존재)                                                                                                                                                                                            | 클라이언트 전면 차단 — 추가/수정/삭제·크롤 갱신은 `/api/community/sources` + `runCrawl`(Admin SDK)만                                                                                                                                                                                                                                                                                                                    |
| `feedback/{feedbackId}` _(전역)_          | 클라이언트 read 불가 — `/api/admin/feedback`(Admin SDK)만                                                                                                                                                               | `create`만: 본인 uid + `status='new'` + `statusUpdatedAt=null` + `createdAt=request.time` + type enum + content 10~2000자 + `screenshotPaths`는 10개 이하 목록이고 모두 `feedback/{auth.uid}/…`(옛 `screenshotPath` 한 장도 허용) + 키 `hasOnly`. update/delete 차단(상태 변경은 어드민 API)                                                                                                                            |

---

## 인덱스 요구사항

| 컬렉션             | 인덱스 필드                                           | 용도                                                               |
| ------------------ | ----------------------------------------------------- | ------------------------------------------------------------------ |
| photos             | `coupleId ASC`, `takenAt DESC`                        | 갤러리 시간순 정렬                                                 |
| photos             | `coupleId ASC`, `folderId ASC`, `takenAt DESC`        | 폴더별 사진 조회                                                   |
| photos             | `coupleId ASC`, `tags ARRAY_CONTAINS`, `takenAt DESC` | 태그별 사진 조회                                                   |
| folders            | `parentFolderId ASC`, `createdAt DESC`                | 부모 폴더별 하위 폴더 조회                                         |
| folders            | `path ARRAY_CONTAINS`                                 | 특정 폴더의 하위 전체 조회 (재귀 삭제)                             |
| cashbookEntries    | `coupleId ASC`, `date DESC`                           | 가계부 최신순                                                      |
| cashbookEntries    | `coupleId ASC`, `date ASC` (월 필터용)                | 월별 조회                                                          |
| forexTrades (v1.1) | `executedAt DESC`                                     | 본인 거래 최신순 (sideHustles 하위라 coupleId·uid는 경로로 결정됨) |
| positions (v1.1)   | `updatedAt DESC`                                      | 본인 포지션 최신순                                                 |
| savings (v1.1)     | `maturesAt ASC`                                       | 만기일 빠른 순                                                     |
| communityPosts     | `status ASC`, `publishedAt DESC`                      | 피드(승인 글 최신순)                                               |
| communityPosts     | `status ASC`, `createdAt DESC`                        | admin 승인 대기 큐                                                 |
| communityPosts     | `status ASC`, `reportCount DESC`                      | admin 신고 검토 (`status='published' AND reportCount >= 1`)        |
| feedback           | `type ASC`, `createdAt DESC`                          | 어드민 유형 필터                                                   |
| feedback           | `status ASC`, `createdAt DESC`                        | 어드민 상태 필터·신규 개수                                         |
| feedback           | `type ASC`, `status ASC`, `createdAt DESC`            | 어드민 유형+상태 필터                                              |
