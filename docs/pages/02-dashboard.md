# 페이지 명세: 대시보드 (/)

## 목적

서비스의 홈 화면. 로그인 전에는 랜딩 페이지, 로그인 후에는 가계부 시각화 대시보드로 동작합니다.

---

## 사용자 스토리

- 커플로서, 우리 가계부의 흐름을 월간/연간으로 한눈에 보고 싶다.
- 커플로서, 카테고리별·유형별(지출/수입) 분포를 빠르게 파악하고 싶다.
- 커플로서, 과거 기간의 가계부 추이를 좌우 화살표로 탐색하고 싶다.
- 커플로서, 지출·수입을 고정/변동으로 나눠 따로 보고 싶다.
- 커플로서, 이번 기간을 전월(직전 기간), 내가 고른 기간, 또는 "평소"(최근 몇 달의 중위값)와 한 카드에서 비교하고 싶다.
- 커플로서, 비교하던 카테고리들을 한 번에 묶어 AI 종합 분석 리포트로 받아보고 싶다.
- 커플로서, 사진 갤러리는 별도 영역에서 진입하고 홈에는 가계부 현황만 보고 싶다.
- 비로그인 방문자로서, 서비스가 어떤 것인지 간단히 파악하고 로그인하고 싶다.

---

## UI 구성

### 비로그인 상태 — 랜딩

```
┌─────────────────────────┐
│                         │
│   UANDI                 │
│                         │
│   둘이서 만드는          │
│   우리만의 일상          │
│                         │
│   사진을 함께 모으고,    │
│   돈을 함께 관리하세요.  │
│                         │
│   ┌───────────────────┐ │
│   │ Google로 계속하기 │ │  ← primary 버튼
│   └───────────────────┘ │
│                         │
└─────────────────────────┘
```

### 로그인 상태 — 가계부 대시보드

```
┌─────────────────────────┐
│  UANDI          [프로필] │  ← Header
├─────────────────────────┤
│                         │
│  ┌───────────────────┐  │
│  │ 🎯 예산 설정     › │  │  ← 진입 카드 → /inner/cashbook/plan/annual
│  └───────────────────┘  │
│                         │
│  [월간] [연간]           │  ← 기간 선택 (Tabs/ToggleGroup)
│                         │
│  ‹  2026년 5월  ›        │  ← 기간 네비게이터 (현재 기간이면 ›는 disabled)
│                         │
│  [전체|지출|수입]        │  ← 그룹 탭 (기본: 전체)
│  [전체 지출|고정|변동]   │  ← 세부 탭 (지출·수입 탭에서만)
│                         │
│  ┌───────────────────┐  │
│  │ 지출 합계 내역 보기 ›│ │  ← KPI 카드(클릭 시 내역 페이지로 이동)
│  │ 1,370,000원        │  │
│  └───────────────────┘  │
│                         │
│  ┌───────────────────┐  │
│  │  [카테고리 도넛]   │  │  ← 카테고리별 분포 + 범례
│  └───────────────────┘  │
│                         │
│  ┌───────────────────┐  │
│  │ 기간 비교 [9월(전월)▾]│  │  ← 비교 대상 선택 버튼 (기본: 직전 기간, 월간은 '평소'도 선택 가능)
│  │ [10월 합계][9월 합계] │  │  ← 두 기간 합계
│  │ 9월 대비 ▲ 16만원(13%)│  │  ← 증감
│  │ 비교할 카테고리 3개 [카테고리 선택›]│ ← 바텀시트(검색+목록)로 선택
│  │ (식비 ✕)(교통 ✕)(월세 ✕)│  │  ← 선택된 카테고리만 칩으로 (기본: 상위 3개)
│  │ [카테고리별 2단 막대] │  │  ← 현재(색) vs 비교(회색)
│  └───────────────────┘  │
│  ┌───────────────────┐  │
│  │ ✨ AI 요약 · 전체 변동 지출  평소 대비│ ← 월간 탭 전용, 자동 생성
│  │ [여행(▲125만원) 영향으로 평소보다 총 132만원 늘었어요.│ ← 총평 두 문장
│  │  여행·식비는 늘고 교통은 줄었어요.]│
│  │ ● 여행         ▲ 125만원│  ← 변화가 큰 5개: 이름 + 증감
│  │ 평소 ▏            0원│  │     비교 대상 막대 (회색)
│  │ 10월 ██████████ 125만원│  │     이번 달 막대 (그룹 색)
│  │ 제주 항공권·숙소가 몰렸어요│  │     AI 한 줄 이유
│  │ ● 교통          ▼ 2만원│  │
│  │ 평소 ██          8만원│  │
│  │ 10월 █           6만원│  │
│  │ [전체 리포트 보기 ›]  │  │  ← 종합 분석 페이지
│  └───────────────────┘  │
│                         │
├─────────────────────────┤
│  [홈] [사진] [가계부]   │  ← Bottom Nav
└─────────────────────────┘
```

---

## 기술 명세

### 데이터 페칭

```ts
// 선택 기간(주/월/년)의 가계부 항목을 범위 쿼리로 조회
query(
  collection(db, `couples/${coupleId}/cashbookEntries`),
  where('date', '>=', periodStart),
  where('date', '<=', periodEnd),
  orderBy('date', 'desc')
);
// → 클라이언트에서 그룹/카테고리/시계열 버킷 집계
```

- 카테고리 메타(아이콘/색상)는 `couples/${coupleId}/cashbookCategories` 1회 조회
- 쿼리 키: `['cashbookEntries', coupleId, 'range', start.toISOString(), end.toISOString()]`

### 짝꿍 내역 실시간 반영 (`CashbookLiveSync`)

둘이 같이 쓰는 가계부라는 약속("둘 중 누가 적어도 바로 함께 보여요")을 지키기 위해, 기간 내역 쿼리 자체를
실시간으로 바꾸지 않고 **최신 내역 1건만 구독**한다(비용 최소). 2026-11 걷기 6구간에서 짝꿍이 적은 수입이
같은 화면에 머문 쪽에는 보이지 않던 문제의 해결.

- `couples/{coupleId}/cashbookEntries` 를 `orderBy('createdAt', 'desc') limit(1)` 로 `onSnapshot` 구독.
  providers에 전역으로 마운트(`CashbookLiveSync`, 로그인·커플 연결 시에만).
- 첫 스냅샷은 무시한다. 이후 최신 문서 id가 바뀌었고 `createdBy`가 내가 아니면(짝꿍이 적음):
  - `['cashbookEntries', coupleId]`·`['hasAnyEntries', coupleId]` 쿼리 무효화 → 대시보드·내역 화면이 그 자리에서 다시 읽는다.
  - 토스트 "{짝꿍}님이 내역을 적었어요"(내역 화면이 아니면 [내역 보기] 액션). `data-testid`는 없고 문구로 확인한다.
- 내 쓰기(`hasPendingWrites`)와 내가 적은 내역은 무시한다(뮤테이션이 이미 무효화한다).
- 수정·삭제는 잡지 않는다(최신 1건 기준). 포커스·재마운트 재조회는 그대로 보조한다.

> 공간 간 이동은 좌측 사이드바(`AppSidebar`)로 통합되어 있다. 다만 우리집 홈에서 자주 쓰는 영역은 사이드바와 별개로 다음 진입점을 둔다.

### 진입점

- **빈 상태 CTA** — 선택 기간에 내역이 하나도 없으면(`dashboard-empty`) "지난달 내역 불러오기"
  버튼(`data-testid="dashboard-import-link"`) → `/inner/cashbook/import` (`pages/inner/cashbook-import.md`).
- **알림 한 줄 (`DashboardNotices` → `DashboardNoticeStrip`)** — 커플 카드 아래, 기간 선택 위
  - 받은 콕 찌르기·예산 권유·짝꿍 초대 카드를 대시보드에 쌓지 않는다(셋이 쌓이면 지출 합계가 첫 화면 밖으로 밀렸다).
    보일 알림을 **받은 콕 찌르기 → 올해 예산 권유 → 짝꿍 초대** 순으로 모아, 가장 급한 한 건의 제목만
    한 줄(`data-testid="dashboard-notice-strip"`)로 보여 준다. 나머지가 있으면 "외 N건"(`dashboard-notice-more`).
  - 한 줄을 누르면 바텀 시트(`dashboard-notice-sheet`)에 아래 카드들이 기존 모습 그대로 전부 나온다.
    카드의 동작(내역 적기·나중에·시작하기·닫기·짝꿍 초대하기)은 시트를 닫고 실행한다.
  - 보일 알림이 없으면 한 줄도 없다.
- **커플 카드 (`CoupleStatusSection` → `CoupleStatusCard`)** — 홈 최상단
  - 짝꿍 연결됨: 접속 상태 + 서로의 한마디 (기존)
  - **짝꿍 미연결(memberUids 1명)**: 커플 카드는 그리지 않고, 알림 시트 안에 `state="invite"` 카드를 보여준다 (`data-testid="couple-status-invite"`).
    "짝꿍과 함께 시작해요 / 짝꿍 초대하기" → 바텀 시트(`data-testid="invite-sheet"`)에 `InviteCodePanel`
    (코드·복사·링크 공유). 코드는 `ensureActiveInviteCode`로 가져온다(만료·소진 시 자동 재발급).
  - 미연결 상태에서는 `couples/{coupleId}`를 실시간 구독한다. 짝꿍이 합류하면 **새로고침 없이**
    연결 카드로 바뀌고, 시트가 열려 있었다면 닫히며 토스트 "OO님이 합류했어요"를 띄운다.
    (`coupleMembers` 쿼리 무효화)
  - 콕 찌르기 버튼은 기존대로 짝꿍이 있을 때만 노출한다.
  - **짝꿍 문서를 못 읽을 때**(상대 `users.coupleId`가 어긋나 규칙에 걸리는 등): `useCoupleMembers`가 그 멤버를
    이름 없는 자리표시로 채워, 연결 카드가 "짝꿍" 이름으로 그려진다. 한 명 실패로 조회 전체가 실패하지 않는다.
  - **커플 문서 자체를 못 읽을 때**: 무한 스켈레톤 대신 카드를 숨긴다.
- **받은 콕 찌르기 카드 (`NudgeReceivedCard`)** — 알림 시트 안(한 줄에서는 맨 먼저). 짝꿍이 보낸 `pending` 콕 찌르기가
  있을 때만 보인다(`data-testid="nudge-received"`). 푸시가 없는 웹·미배포 환경에서도 요청을 앱 안에서 알 수 있게 한다.
  - "{짝꿍}님이 콕 찔렀어요 🐹" + 요청 문구(빈 문구면 "가계부 입력을 부탁했어요").
  - [내역 적기](`nudge-received-add`): 상태를 `seen`으로 바꾸고 `uandi:quick-add`로 말랑이 대화(`/inner/cashbook/assistant`)를 연다.
  - [나중에](`nudge-received-dismiss`): 상태를 `dismissed`로.
  - 실시간: `nudges where toUid == 나 and status == 'pending' orderBy createdAt desc limit 1`을 `onSnapshot`으로 구독해
    짝꿍이 보내는 순간 새로고침 없이 나타난다. 상세는 `pages/inner/cashbook-nudge.md`.

- **올해 예산 권유 카드 (`AnnualPlanPromptCard`)** — 알림 시트 안
  - 위저드로 **자동 이동하지 않는다**(2026-11 걷기에서 첫 주 유저에게 과했다고 판단). 두 가지 모습이 있다.
  - `variant="start"` — 올해 연간 플랜이 없을 때(`useAnnualPlan(year)` → null).
    "올해 예산 세우기 · 약 5분" + 설명 한 줄 + [시작하기](`data-testid="annual-plan-prompt-start"` → `/inner/cashbook/plan/annual/wizard?step=intro`).
  - `variant="resume"` — 플랜은 있는데 **위저드를 끝내지 않았을 때**(리비전 0개). 위저드를 중간에 나가면 플랜이 남아 카드가 사라지는 걸 막는다.
    "예산 이어서 세우기" + "{n}개 항목을 적었어요. 이어서 적으면 완성돼요"(n = 금액이 있는 항목 수) + [이어서 하기](`annual-plan-prompt-resume` → `plan.wizardLastStep`이 있으면 그 단계, 없으면 인트로).
  - 닫기(`annual-plan-prompt-dismiss`)는 두 모습 모두 같다: `localStorage['moa:annual-plan-card-dismissed:{year}']`에 **다시 보일 시각**(닫은 시각 + 30일)을 기록하고 그때까지 숨긴다. 위저드를 완료(리비전 생성)하면 영구히 사라진다. 그 사이엔 가계부 설정 → 예산로 들어갈 수 있다.
  - `data-testid="annual-plan-prompt"`
- **내역 진입 — 합계 KPI 카드 재사용**
  - 별도 진입 UI를 추가하지 않고, 기존 합계 KPI 카드(`dashboard-total`)를 `next/link`로 감싸 클릭 시 `/inner/cashbook/history`로 이동
  - 카드 우상단에 `내역 보기 ›` 보조 라벨 표시, `data-testid="dashboard-total"` 유지
  - 현재 대시보드의 기간·그룹 상태를 쿼리 파라미터로 넘겨 내역 페이지 초기 필터로 적용
    - 월간: `?year=YYYY&month=M`(0-based) → 내역 페이지 월 모드(월 스테퍼 사용 가능)
    - 연간: `?start=YYYY-MM-DD&end=YYYY-MM-DD` → 내역 페이지 커스텀 기간
    - `&type=expense|income` (현재 그룹) → 타입 필터 (합계 카드는 전체 탭에 없으므로 항상 지정됨)
    - 내역 페이지는 최초 렌더에서 한 번만 반영하고 URL에서 파라미터를 제거한다

### 필터 유지 (URL 쿼리, `useDashboardFilters`)

- 기간 단위·기준 기간·그룹·세부 필터·비교 기간·선택 카테고리를 `/inner/cashbook` 쿼리에 저장해 다른 페이지에 다녀와도 유지
  - `period`(monthly 기본 생략, 예전 `weekly` 값은 monthly로 처리), `at`(기준 기간 시작일 `YYYY-MM-DD`, 현재 기간이면 생략), `group`, `sub`, `cmp`(직접 고른 비교 기간 `YYYY-MM-DD` 또는 평소 `median` — 월간 탭에서만 유효), `cat`(비교 대상 카테고리, 반복 키, 빈 값=모두 해제), `donut`(전체 도넛 표시 카테고리, 반복 키), `alt`(반대쪽 탭(월간↔연간)에서 마지막으로 보던 기간 시작일, 탭 전환 시 복원)
  - 잘못된 값·미래 날짜는 무시하고 기본값
- 쿼리 없이 진입하면(헤더 내역 버튼·사이드바 링크 등) 기본 필터로 시작한다
- 필터는 React 상태로 즉시 반영하고 URL은 `window.history.replaceState`로 뒤따라 맞춘다 (연속 클릭 유실 방지). `router.replace`는 필터마다 서버 왕복 내비게이션이 경합해 히스토리에 중간 상태가 남으므로 쓰지 않는다

### 기간 선택기 (`PeriodSelector`)

- shadcn `Tabs` 또는 ToggleGroup, `monthly | yearly` (주간 탭은 제거됨)
- `data-testid="period-selector"`
- 탭을 오가면 각 탭에서 마지막으로 보던 기간을 복원한다. 처음 여는 탭은 현재 cursor를 해당 단위로 정규화: `cursor.startOf(unit)` (예: 2025년 3월 → 2025년)
- 기본값: `monthly`

### 기간 네비게이터 (`PeriodNavigator`)

- `‹  {라벨}  ›` 형태, `data-testid="period-navigator"`
- 라벨 형식:
  - monthly: `YYYY년 M월`
  - yearly: `YYYY년`
- 좌측 화살표(`prev`): cursor를 -1 unit 이동
- 우측 화살표(`next`): cursor를 +1 unit 이동, **현재 기간일 때 disabled** (미래 이동 차단)
- `isCurrentPeriod(period, cursor)`로 판단

### 그룹 탭 (`GroupTabs`)

- shadcn `Tabs`, 값: `all | expense | income` (기본 `all`)
- 라벨: 전체 / 지출 / 수입
- `data-testid="group-tabs"`
- `entry.type === group`로 필터
- `전체` 탭은 **수입 대비 지출 게이지(`IncomeExpenseMeter`)만** 보여준다 (`typeTotals`)
  - 트랙 = 수입(100%), 채움 = 지출. 우측 상단에 `지출/수입` 비율(`meter-percent`), 아래 수입·지출 금액 박스
  - 상태 줄(`meter-status`): 수입 이하면 `😎 남은 금액 N원`, 넘기면 막대를 가득 채우고 `🚨 수입보다 N원 더 썼어요`
  - 수입이 0이고 지출만 있으면 **게이지를 접고 지출 합계 요약(`meter-expense-only`)** 으로 바꾼다: 제목 `지출 합계` + 큰 금액(`meter-expense`, 기본 글자색) + 작은 `수입 0원` 한 줄(`meter-income`). 막대·비율(`meter-percent`)·상태 줄은 없다. 비율을 낼 수 없는데 가득 찬 빨간 막대는 수입 초과 경고와 같아 보였고 비율 자리의 `—`는 오류처럼 읽혔다(2026-12-04). 월급날 전에는 수입이 없는 게 당연한데 `아직 수입을 안 적었어요`가 빠뜨린 것처럼 읽혀 재촉 문구도 두지 않는다. 월급날(정기 수입 발생일)은 선택 설정이라 대부분 비어 있어 분기 근거로 쓰지 않는다(2026-11-07). 수입이 생기면 게이지로 돌아간다.
  - 수입·지출이 모두 0이면 게이지 틀을 유지하고 비율 `—`, 상태 줄에 `이 기간엔 수입·지출 내역이 없어요`.
  - 전체 탭의 게이지 카드 아래에 **최근 내역 카드(`RecentEntriesCard`)** — 방금 적은 내역이 대시보드에서 바로 보이게 한다.
    - 현재 기간의 내역을 날짜 내림차순으로 최대 3건(`EntryCard`, 날짜 표시). 내역이 없으면 카드도 없다.
    - 행마다 **작성자 아바타**(`AuthorAvatar`, `entry-author-avatar`)를 붙여 누가 적었는지 보인다(내역 화면과 동일, `useCoupleMemberMap`).
    - 제목은 이번 달·올해를 볼 때 "최근 내역", 지난 기간을 볼 때는 기간 이름을 붙여 "2026년 10월 내역" / "2025년 내역"(기간 내비게이터 라벨 + " 내역").
      지난 달 카드에 "최근"이라고 쓰면 이번 달 내역으로 읽힌다(2026-12-07 이용자 제보).
    - [전체 보기](`recent-entries-all`)와 행 클릭은 **보고 있는 기간을 그대로 넘겨** 내역 화면을 연다 — 월간은 `?year=&month=`, 연간은 `?start=&end=`
      (`buildHistoryHref`). 유형 필터는 넘기지 않는다(전체 탭). 쿼리 없이 보내면 내역 화면이 이번 달로 열려, 카드에서 본 내역이 "전체"에 없게 된다.
    - `data-testid="recent-entries"`
  - 합계 KPI 카드·고정/변동 세부 탭·기간 비교 차트는 숨김 (수입·지출 카테고리가 섞이면 의미가 없기 때문)
  - 카테고리별 분석은 지출/수입 탭에서

### 고정/변동 세부 탭 (`SubGroupTabs`)

- 그룹 탭이 `expense` 또는 `income`일 때만 그룹 탭 아래에 표시 (`data-testid="subgroup-tabs"`)
- 값: `all | fixed | variable`, 라벨: `전체 지출 / 고정 지출 / 변동 지출` (수입은 `… 수입`)
- 분류 기준은 엔트리 카테고리(타입+이름)의 `subGroup`
  - 고정: `fixed_expense`, `regular_income`
  - 변동: 그 외 (`variable_common`, `variable_personal`, `irregular_income`)
  - 카테고리 메타에 없는(삭제·이름 변경된) 카테고리는 변동으로 취급
- 합계 KPI·도넛·기간 비교 차트 모두에 적용. KPI 라벨은 `고정 지출 합계`처럼 접두어가 붙는다.
- 그룹 탭을 바꾸면 세부 필터는 `all`(전체 지출/전체 수입)로 리셋

### 기간 비교 차트 (`PeriodCompareChart`)

- `data-testid="period-compare"`, 막대 차트는 `data-testid="trend-chart"`
- 비교 기간 기본값: 직전 기간 (월간=전월, 연간=전년). 기본값일 땐 버튼에 `(전월)` 같은 보조 라벨 표시
- 비교 대상 선택: 헤더 버튼(`compare-period-button`) → 바텀 시트(`compare-picker-sheet`, 월간 제목 `비교 대상 선택`)의 `CompareTargetPicker`
  - 같은 단위의 기간 선택 (`PeriodPicker`, 미래 기간 불가). 직전 기간을 다시 고르면 기본값으로 되돌린다
  - **월간 탭만** 맨 위에 `평소와 비교 · 최근 6개월 중위값`(`compare-target-median`) 옵션. 그 아래 "또는 특정 달과 비교" 구분선 + 달 선택. 평소를 고른 상태에선 달 선택 표시가 없다
  - 기간 단위 변경·기준 기간 이동 시 비교 기간은 직전 기간으로 리셋. 단 **평소는 기준 달을 따라 움직이는 비교 대상이라 기준 달을 옮겨도 유지**하고, 연간 탭으로 바꿀 때만 리셋한다
- 비교 대상 = 평소 (`cmp=median`) — 별도 카드 없이 이 차트가 그대로 평소와 비교한다
  - 평소 = **기준 달 직전 6개월(`MEDIAN_WINDOW_MONTHS`)** 중 그 그룹(+세부 필터)에 기록이 있는 달들의 **중위값**. 버튼 라벨 `평소 (6개월 중위값)`, 증감 문구 `평소 대비 ▲ …`
  - 막대: 카테고리마다 이번 달 vs 그 카테고리의 월 금액 중위값 (기록 있는 달에서 그 카테고리가 없으면 0원으로 셈). 옵션은 이번 달 금액이나 평소 금액이 있는 카테고리
  - 요약 합계: 막대 합이 아니라 **비교 중인 묶음(선택 카테고리, 없으면 범위 전체)의 달 합계를 낸 뒤의 중위값** (`selectionMedian`). 카테고리별 중위값의 합과 다를 수 있다
  - 기록 있는 달이 **2개월 미만**이면 요약·차트 대신 안내(`compare-unavailable`, "지난달 기록이 2개월 이상 쌓이면 평소와 비교해 드려요")
  - 데이터: 기준 달과 직전 6개월을 `useCashbookEntriesInRange`와 같은 쿼리 키로 월 단위 조회(`useQueries`, `useMonthlyMedianComparison`) — 평소를 골랐을 때만 조회, 이미 본 달은 캐시 재사용
- 탭별 비교 대상
  - **지출·수입 `전체`**: 그 그룹 **총액만** 비교 (막대 1줄 `전체 지출`/`전체 수입`). 카테고리 선택 영역 없음. 도넛의 카테고리 선택과 연동하지 않는다
  - **고정/변동 탭**: 선택이 없으면(기본) 그 세부 그룹 총액 1줄(`전체 고정 지출` 등)로 비교, 카테고리를 고르면 고른 카테고리끼리 비교
- 요약(`compare-summary`): 막대와 같은 기준의 현재 기간 / 비교 기간 합계. 카테고리를 고른 경우에만 위에 `선택한 카테고리 N개 합계` 캡션(`compare-summary-caption`)
- 증감(`compare-delta`): `▲/▼ 금액 (비율%)`. 수입은 증가=income 색, 지출은 증가=expense 색
  - 연한 배경 띠(`rounded-lg bg-muted/50`)로 감싸고 문구 전체 semibold, 금액은 extrabold
  - 맨 앞 이모지(`compare-delta-emoji`): 좋은 변화(지출 감소, 수입 증가)는 😎, 나쁜 변화는 🚨. 변동 없음이면 이모지 없음
  - 비교 대상 합계가 0원이면(가계부 첫 달처럼 비교 기간에 기록이 없을 때) 증감·이모지 대신 `{비교 대상} 기록이 없어 비교할 수 없어요`를 보여준다 — 첫 달 지출이 통째로 `🚨 ▲`로 읽히지 않게
- 차트: `recharts BarChart`(가로) — 카테고리당 현재(그룹 시맨틱 색)·비교(회색) 막대 2개, 현재→비교 금액 내림차순
- 막대 금액 라벨은 만원 단위 (`170만원`, `28만원`, 1만 미만은 `5,000원`)
- 비교 대상 카테고리 선택
  - 카드에는 `비교할 카테고리 N개` 개수만 표시하고, 선택된 카테고리는 막대 차트로만 보여준다 (별도 칩 없음 — 추가/제외는 시트에서)
  - `카테고리 선택`(`compare-category-button`) → 바텀시트 `CompareCategorySheet`(`compare-category-sheet`)
    - 상단 검색창(`compare-category-search`, 이름 부분 일치) + 체크 목록(`compare-category-option-{name}`, 색 점 + 이름만 — 금액 비교는 차트에서 하므로 목록엔 표시하지 않음)
    - `전체 해제` / `N개 적용`(`compare-category-apply`). 적용을 눌러야 반영, 그냥 닫으면 변경 없음
    - 상위/하위(2단계) 분류: 카테고리 메타의 `parentCategoryId`로 하위를 상위 아래에 들여써 묶음(`compare-category-group-{상위}`)
      - 상위 행(`compare-category-group-toggle-{상위}`)은 상위 자신(직접 기록된 내역이 있을 때) + 하위 전체를 한 번에 선택/해제, 일부만 선택되면 `partial`(−) 표시
      - 상위에 직접 기록된 내역이 없으면 상위는 묶음 헤더로만 쓰이고 선택 대상(칩·막대)에는 하위만 들어간다
      - 하위가 없는 카테고리는 묶음 없이 단독 항목. 그룹 순서는 금액순 목록에서 처음 등장한 순서
      - 검색: 상위 이름이 맞으면 하위 전체, 하위 이름이 맞으면 상위 헤더 + 일치하는 하위만
    - 열 때 검색창 자동 포커스 안 함 (모바일 키보드가 목록을 가리지 않게)
  - 옵션: 두 기간 중 어느 한쪽에라도 금액이 있는 카테고리 (현재→비교 금액 내림차순)
  - 기본 선택: **없음**(총액 비교). 개수 제한 없음
  - 선택한 카테고리만 막대로 비교하고, 요약 합계·증감도 같은 선택 기준으로 계산
  - 기간 단위·기준 기간·그룹·세부 필터 변경 시 기본값으로 리셋, 비교 기간만 바꿀 때는 선택 유지
  - 선택 0개면 총액 1줄로 비교
- 두 기간 모두 내역이 없으면 EmptyState ("비교할 내역이 없어요")
- 비교 기간 데이터는 `useCashbookEntriesInRange`로 별도 범위 쿼리, 로딩 중엔 요약·차트 자리에 Skeleton

### AI 요약 카드 (`CompareAiSummary`)

- 기간 비교 카드 **바로 아래** 별도 카드(`compare-ai-summary-card`). 월간 탭 + 지출/수입 탭 전용
- 비교 대상에 기록이 하나도 없으면(가계부 첫 달) 카드를 띄우지 않고 리포트도 요청하지 않는다
  - 카드 모양은 다른 카드와 같고, **전용 글꼴**(`font-ai` = IBM Plex Sans KR, `@fontsource/ibm-plex-sans-kr`)로 AI 분석 영역임을 구분한다 (참고한 Monotype Seol Sans와 같은 휴머니스트 계열의 무료 대체)
  - 글자는 굵게 쓰지 않는다: 총평·카테고리 이름은 보통, 증감·`AI 요약` 라벨만 medium
  - 예외로 **AI 한 줄 이유는 강조**: medium + 형광펜처럼 글자 아래쪽에 옅은 노란(`--warning`) 띠
- 지금 비교 중인 범위(고른 카테고리, 없으면 `전체 지출`/`전체 고정 지출` 같은 총액 범위)에서 비교 대상 대비 **변화가 큰 5개**(`pickTopChanges`)를 시각화한다 (`compare-ai-summary`)
  - 헤더: `✨ AI 요약 · {범위}` + 우측 `{평소|M월} 대비`
  - 총평(`compare-ai-summary-overall`): 헤더와 목록 사이, 연한 배경 띠에 **두 문장** (`composeOverallSummary` — 숫자·카테고리는 계산값이라 AI 응답을 기다리지 않고 바로 보인다)
    1. 총 증감과 그 원인: `여행(▼56만원)·서비스 구독(▼51만원) 영향으로 2026년 8월보다 총 2만원 줄었어요.` — 원인 = 총 증감과 같은 방향으로 가장 크게 움직인 카테고리 최대 2개. 비교 금액이 없으면 안내, 0원이면 `… 대비 총액은 그대로예요.`
    2. 늘고 준 카테고리: `신용이자·데이트는 늘고 여행·서비스 구독·특별은 줄었어요.` — 큰 변화 5개 기준, 한쪽만 있으면 `…는 늘었어요./…는 줄었어요.`
  - 행(`compare-ai-summary-item-{이름}`): 색 점·이름·증감(`▲/▼ N만원`, 0이면 `변동 없음`) / 비교 대상/이번 달 **막대 두 줄**(`compare-ai-summary-bar-{compare|current}-{이름}`, 라벨 `평소`·`9월` / `10월` + 금액. 비교 대상은 회색, 이번 달은 그룹 색. 다섯 카테고리가 같은 축 — 가장 큰 금액이 100%) / AI 한 줄 이유(`compare-ai-summary-reason-{이름}`)
  - 막대는 기간 비교 데이터로 바로 그린다. 이유는 AI 리포트 `## 📊 요약` 섹션의 `- 카테고리: 이유` 줄(`parseSummaryReasons`)을 카테고리별로 붙이고, 받기 전엔 스켈레톤
  - 하단 `전체 리포트 보기 ›`(`compare-ai-analysis`) → 분석 페이지 `/inner/cashbook/analysis?group=…[&sub=…][&at=…][&cat=…(반복)][&cmp=median|YYYY-MM-DD]`. 상세: `docs/pages/inner/cashbook-category-analysis.md`
- **자동 생성**: 범위·기준 달·비교 대상이 **1초 동안 그대로면**(`useDebounce`) 요청한다. 연달아 바꾸는 동안엔 요청하지 않음
  - 분석 페이지와 **같은 쿼리 키**(`useCategoryAnalysisReport`)라 같은 조건은 한 번만 요청하고, 전체 리포트로 가면 다시 요청하지 않는다 (일일 한도 50회 보호)
  - 실패 시(한도 초과 등) 막대는 그대로 두고 메시지 + `다시 시도`(`compare-ai-summary-retry`)
- 비교할 막대가 없거나 평소 표본 부족 안내 중이면 카드 없음. 연간·전체 탭엔 없음

### 카테고리 도넛 차트 (`CategoryDonutChart`)

- `recharts PieChart` + shadcn `ChartContainer`, innerRadius로 도넛
- `data-testid="category-donut"`
- 카테고리별 합계 → 도넛 슬라이스
- **지출·수입 `전체` (고정/변동 도넛)**: 기본은 `고정 지출`/`변동 지출`(수입은 `… 수입`) 2조각 (`byFixedVariable`)
  - 카드 상단 `카테고리 선택`(`donut-category-button`) → `CompareCategorySheet`(제목 `표시할 카테고리 선택`, 현재 기간 카테고리, 상위/하위 묶음)
  - 고르면 도넛은 고른 카테고리별 조각, 합계 KPI도 고른 카테고리 합계로 바뀌고 라벨에 `(카테고리 N개)` 표시
  - 전체 해제 후 적용하면 기본(고정/변동)으로. 기간·그룹·세부 필터 변경 시 리셋
- **상위/하위 합산 (`CategoryBreakdown`, 고정/변동 탭)**: 하위 카테고리 금액을 상위로 합쳐 상위 하나를 한 슬라이스로 표시 (`byParent`)
  - 하위가 있는 상위는 범례 항목(`category-donut-item-{상위}`)에 `›`, 슬라이스·범례를 누르면 그 상위의 하위 비율 도넛으로 펼침
  - 펼친 화면 상단 `‹ {상위} {합계}`(`category-donut-back`)로 되돌아감
  - 상위에 직접 기록한 금액은 하위 목록에서 `{상위}(기타)`로 구분
  - 기간·그룹·세부 필터가 바뀌면 상위 화면으로 리셋
  - 기간 비교 막대는 이 합산과 무관하게 기록된 카테고리 단위 유지
- 카테고리 메타 `color`를 그대로 사용 (메타 없으면 중립색). 하위 도넛도 하위 카테고리 색 사용
  - 한 도넛 안에서 색이 겹치면 금액이 큰 쪽은 원색, 나머지는 같은 계열의 다른 명도 (`distinctColors`)
  - 범례 색 칩 `category-donut-swatch-{이름}`
  - 색 규칙 상세: `docs/pages/inner/cashbook-categories.md` 「2.3 카테고리 색상 규칙」
- 우측 또는 하단에 범례(라벨+%)
- 빈 데이터 처리:
  - 부모(`BudgetDashboard`)는 그룹 필터 적용 후 entries가 비면 `dashboard-empty` 통합 EmptyState로 차트 영역 전체를 대체한다.
  - 도넛 컴포넌트 자체도 안전망으로 `data=[]` 또는 `total=0`일 때 EmptyState를 표시한다 (재사용 시 보호).

### 합계 KPI 카드

- `data-testid="dashboard-total"`
- 지출/수입 탭에서만 표시 (전체 탭엔 없음)
- 선택 그룹(+세부 필터)의 기간 `amount` 합계
- 색상: 지출=expense, 수입=income

### 로딩 상태

- 차트 영역 각각 `Skeleton`

### 빈 데이터 상태

- 그룹 필터 적용 후 entries가 비면 차트 영역 전체를 `dashboard-empty` 통합 `EmptyState`로 대체한다 ("이 기간엔 내역이 없어요").

---

## 관련 문서

- 가계부 도메인: `03-domain-models.md` → CashbookEntry, CashbookCategory
- 카테고리 분류: `pages/inner/cashbook-categories.md`
- 카테고리 AI 종합 분석(기간 비교 드릴다운): `pages/inner/cashbook-category-analysis.md`
- 사진 갤러리: `pages/inner/photo-gallery.md`
- 가계부 상세: `pages/inner/cashbook.md`
