# 사용 분석 (Firebase Analytics / GA4)

사용자가 앱을 어떻게 쓰는지(가입 → 커플 연결 → 첫 기록 → 재방문) 보기 위한 행동 분석.
Firebase 프로젝트에 연결된 GA4 속성 하나로 웹·앱(WebView) 데이터를 함께 받는다.

핵심 지표(살아 있는 가계부 수)는 GA4가 아니라 Firestore로 계산한다. GA4는 그 지표가 왜 움직이는지 볼 때 쓴다 — `docs/12-metrics.md`.

## 원칙

- **가계부 내용은 보내지 않는다.** 금액, 메모, 카테고리 이름, 이메일·이름 등은 이벤트 파라미터에 넣지 않는다.
  파라미터는 정해진 값(enum)과 개수만 허용한다.
- **동의한 사용자만 보낸다.** 답하기 전, 거절, 로그아웃 상태에서는 GA를 불러오지도 않는다(아래 「동의」).
- **URL도 정리해서 보낸다.** 쿼리스트링은 버리고 아래 경로 세그먼트는 가린 `page_location`을 초기화 전에 지정한다.
  - `/invite/{code}` → `/invite/:code`
- **page_view는 첫 로드만 gtag 자동 전송, 이후 화면 이동은 직접 보낸다.** gtag는 `send_page_view: false`를 무시하고
  첫 로드에 page_view를 자동으로 보낸다(정리된 `page_location` 사용). 그래서 `trackPageView`는 첫 호출을 건너뛴다.
  GA4 향상된 측정은 꺼 둔다 — 켜면 화면 이동(브라우저 기록 변경) 때 page_view가 중복된다.
- **user_id·사용자 속성은 `{ global: true }`로 보낸다.** Firebase 기본 방식(gtag `config` update)은 현재 gtag.js에서
  이후 이벤트에 `uid`·`up.*`가 붙지 않는다. `global`은 gtag `set`을 써서 모든 이벤트에 붙는다.
- **환경별로 켜는 스위치는 `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` 하나다.** 값이 없거나 에뮬레이터 모드
  (`NEXT_PUBLIC_FIREBASE_USE_EMULATOR=true`)면 아무것도 보내지 않는다. 로컬·E2E·Preview 데이터가 섞이지 않도록
  Vercel에는 **Production 환경에만** 넣는다.
- 웹 SDK(`firebase/analytics`)만 쓴다. 모바일 앱은 WebView라 같은 코드로 수집되고, 앱/웹 구분은 사용자 속성으로 한다.
  (네이티브 SDK로 이벤트를 넘기는 방식은 앱 버전·설치 경로가 필요해질 때 검토)

## 동의 — 「이용 기록 보내기」

`users/{uid}.analyticsConsent`에 `{ granted, updatedAt }`으로 사람마다 따로 남긴다. 값이 없으면 아직 묻지 않은 것이고, 보내지 않는다.

- **한 번 묻는다.** 답한 적 없는 사용자가 대시보드에 들어오면 동의 시트를 띄운다(`useAnalyticsConsentPrompt`).
  온보딩 투어나 안 읽은 공지가 뜨는 방문에는 묻지 않고 다음 방문으로 미룬다.
  - 「동의할게요」 → `granted: true`. 「동의하지 않을게요」와 답 없이 닫기 → `granted: false`. 다시 묻지 않는다.
  - 「개인정보처리방침 보기」는 답으로 치지 않는다. 다음 방문에 다시 묻는다.
  - 시트에는 보내는 것·보내지 않는 것·목적·받는 곳·보관 기간을 적는다. 방침(`content/legal/privacy.{ko,en}.tsx`)과 내용이 같아야 한다.
- **설정(`/settings`)의 「이용 기록 보내기」 스위치**로 언제든 바꾼다. 기본은 꺼짐이다.
- 끄면 새로고침 없이 전송을 멈추고 분석용 쿠키(`_ga`, `_ga_*`)를 지운다. 이미 보낸 기록은 GA에 남는다.
- 저장에 실패하면 이전 답으로 되돌리고 알려 준다.

동의한 사람만 세므로 **GA의 사람 수는 실제보다 적다.** 비율과 순서만 참고한다. 특히 가입·커플 연결(`sign_up`, `couple_created`,
`couple_joined`)은 동의를 묻기 전에 일어나 거의 잡히지 않는다. 핵심 지표는 Firestore로 재므로 영향이 없다(`docs/12-metrics.md`).

## 사용자 식별

| 항목                          | 값                          | 비고                                    |
| ----------------------------- | --------------------------- | --------------------------------------- |
| `user_id`                     | Firebase Auth uid           | 웹·앱을 오가는 같은 사람을 한 명으로 셈 |
| 사용자 속성 `client_platform` | `web` \| `android` \| `ios` | 네이티브 브리지로 판별                  |
| 사용자 속성 `has_couple`      | `true` \| `false`           | 커플 연결 여부                          |

사용자 속성은 GA4 관리 → 맞춤 정의에 등록해야 보고서에서 보인다.

## 이벤트

| 이벤트                | 파라미터                                   | 시점                                              |
| --------------------- | ------------------------------------------ | ------------------------------------------------- |
| `page_view`           | `page_location`, `page_path` (정리된 경로) | 경로가 바뀔 때                                    |
| `sign_up`             | `method`: `google` \| `apple` \| `other`   | 처음 로그인해 사용자 문서를 만들 때               |
| `couple_created`      | —                                          | 온보딩 「처음 시작해요」로 공간 생성 성공         |
| `couple_joined`       | —                                          | 초대 코드로 합류 성공                             |
| `entries_added`       | `source`, `count`                          | 가계부 내역 저장 성공                             |
| `annual_plan_created` | —                                          | 연간 목표(플랜) 생성 성공                         |
| `feedback_submit`     | `type`: `bug` \| `idea` \| `other`         | 의견 보내기 제출 성공 (내용·이메일은 보내지 않음) |
| `feature_used`        | `feature`, `via` (아래 표)                 | 가계부 기능을 써서 결과가 나온 때                 |

`entries_added.source`

| 값          | 진입점                                       |
| ----------- | -------------------------------------------- |
| `history`   | 내역 화면에서 직접 입력                      |
| `assistant` | 앱 FAB으로 연 말랑이 대화(직접 입력 폼 포함) |
| `bubble`    | 안드로이드 플로팅 버블(`/overlay/quick-add`) |
| `import`    | 명세 가져오기(`/inner/cashbook/import`)      |

AI 분석 리포트 열람 같은 화면 단위 지표는 별도 이벤트 없이 `page_view`의 `page_path`로 본다.

### `feature_used` — 어떤 기능을 많이 쓰는지

가계부 기능 중 어떤 것이 쓰이는지 표 하나로 보기 위한 이벤트다. `page_view`로는 알 수 없다 — 대시보드가 첫 화면이라
방문 수가 항상 가장 많고, 한 화면 안에서 무엇을 했는지는 남지 않는다.

- **서비스 목적에 직접 답하는 기능만 센다**(`docs/12-metrics.md`). 내역 수정·삭제·나누기, 필터, 카테고리 관리, AI 설정처럼
  정리와 관리에 쓰는 기능은 세지 않는다.
- **한 번의 행동에 한 번만 보낸다.** 여러 건을 한꺼번에 처리해도 1회다(건수가 필요한 것은 `entries_added.count`뿐).
- **저장·전송에 성공했을 때만 보낸다.** 시트를 열었다 닫거나 확인 카드를 취소한 것은 세지 않는다.
- 어떤 카테고리인지, 얼마인지, 무엇을 물었는지는 보내지 않는다.
- **2027-01-06 0시(서울)부터 GA로 보낸다**(`apps/web/src/lib/feature-usage-start.ts`). 방침 16조에 따라 앱 공지로 먼저 알리고 7일 뒤에
  시작한다. 2026-12-29 첫 배포 직후 잠깐 보낸 값이 있으므로 보고서는 1월 6일부터 읽는다.

`feature_used.feature`

| 값                  | 기능                                                                                                        | 설명하는 것     |
| ------------------- | ----------------------------------------------------------------------------------------------------------- | --------------- |
| `entry_add`         | 내역 추가. `entries_added`와 함께 나간다(순위 표에 추가도 들어가도록). 경로별 구분은 `entries_added.source` | 적는 수고 덜기  |
| `assistant_chat`    | 말랑이에게 메시지 보내기(보낸 때 1회, 실패한 답 다시 받기는 세지 않음)                                      | 적는 수고 덜기  |
| `recurrence`        | 고정 지출·정기 수입의 정기 발생 등록·수정·해제                                                              | 적는 수고 덜기  |
| `prediction_review` | 내역 화면의 예상 수입/지출을 추가·거절                                                                      | 적는 수고 덜기  |
| `calendar_view`     | 내역 화면을 달력 보기로 전환                                                                                | 우리 집 돈 알기 |
| `budget`            | 예산 항목 추가·수정·삭제, 일괄 수정 저장, 위저드 완료                                                       | 우리 집 돈 알기 |
| `forecast_plan`     | 현금흐름 계획 추가·수정·삭제                                                                                | 우리 집 돈 알기 |
| `forecast_balance`  | 현금흐름 실제 잔액 저장                                                                                     | 우리 집 돈 알기 |
| `nudge`             | 콕 찌르기 전송                                                                                              | 함께 보기       |

대시보드·현금흐름을 **보기만 한 것**은 `page_view`의 경로로 센다.

`feature_used.via`

| 값          | 뜻                                                        |
| ----------- | --------------------------------------------------------- |
| `screen`    | 화면에서 직접 했다(플로팅 버블·명세 가져오기 포함)        |
| `assistant` | 말랑이 대화에서 했다. `assistant_chat`은 항상 `assistant` |

세지 않는 것:

- 위저드의 단계별 저장(완료할 때 `budget` 1회)
- 정기 발생이 그대로인 카테고리 저장
- 말랑이가 저장한 내역 [되돌리기]
- 정기 발생 제안 닫기, 정기 발생 자동 기록(사용자가 한 행동이 아니다)

예상 수입/지출을 추가하면 내역이 생기지만 `prediction_review`로만 세고 `entry_add`로는 세지 않는다.

**읽는 법**: GA4 탐색 → 자유 형식에서 행에 `feature`(열에 `via`), 값에 **총 사용자**와 이벤트 수를 두고, 이벤트 이름을
`feature_used`로 거른다. 순위는 총 사용자(그 기능을 쓴 사람 수)를 기간의 활성 사용자로 나눈 비율로 본다 — 이벤트 수만 보면
몇 사람이 많이 쓴 기능이 앞에 온다. 사용자 수가 적을 때는 순위가 쉽게 뒤집히므로 방향만 참고한다.

**기능을 추가할 때**: `apps/web/src/lib/analytics.ts`의 `FeatureName`과 위 표에 값을 함께 추가하고, 저장에 성공한 자리에서
`trackFeature(feature, via)`를 부른다. 수집 항목이 늘면 개인정보처리방침(ko/en)도 같이 고친다.

## 구현 위치

- `apps/web/src/lib/analytics.ts` — 초기화, `trackEvent`·`trackFeature`·`trackEntriesAdded`, 경로 정리, 사용자 식별
- `apps/web/src/components/AnalyticsTracker.tsx` — 동의 반영, 경로 변경 시 page_view, 로그인 사용자 식별 (Providers에 마운트)
- `apps/web/src/hooks/useAnalyticsConsent.ts`·`useAnalyticsConsentPrompt.ts`, `src/components/analytics/AnalyticsConsentSheet.tsx`,
  `src/components/settings/AnalyticsSettingRow.tsx` — 동의 저장·묻기·설정 행

## 테스트

에뮬레이터 모드에서는 GA로 보내지 않는 대신 `trackEvent`가 이벤트를 `window.__analyticsEvents`에 쌓는다.
E2E(`e2e/specs/analytics-feature-usage.spec.ts`)가 이 배열로 이벤트 이름·파라미터·횟수를 확인한다. 새로고침하면 비워진다.
동의하지 않은 사용자의 이벤트는 여기에도 쌓이지 않는다. `authedContext`의 기본 답은 「보내지 않음」이고 `seedAnalyticsConsent`로 바꾼다.
동의 흐름은 `e2e/specs/analytics-consent.spec.ts`가 확인한다.

## 운영 설정 (콘솔에서 수동)

1. Firebase 콘솔 → 프로젝트 설정 → 통합 → Google Analytics 사용 설정, 웹 앱의 `measurementId` 확인
2. GA4 관리 → 데이터 수집 → **Google 신호 끄기** (소규모 데이터가 임계값 처리로 가려지는 것 방지)
3. GA4 관리 → 데이터 스트림(웹) → **향상된 측정 토글이 꺼져 있는지 확인**.
   아래에 표시되는 「측정: 페이지 조회」는 끌 수 없는 표준 측정이라 그대로 둔다(첫 로드 page_view는 코드에서 중복을 막는다).
   (확인: 프로덕션에서 `google-analytics.com/g/collect` 요청 중 `en=page_view`가 화면당 한 번만 나가야 한다)
4. GA4 관리 → 맞춤 정의 → 사용자 범위 `client_platform`, `has_couple` / 이벤트 범위 `source`, `method`, `feature`, `via` 등록
   (등록하기 전에 쌓인 값은 보고서에 나오지 않으므로 이벤트를 배포하기 전에 등록한다)
5. Vercel `uandi-web` Production 환경변수에 `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` 추가 후 재배포
6. GA4 관리 → 데이터 보관 → 사용자·이벤트 데이터가 **14개월 이하**인지 확인(방침과 동의 시트에 적은 기간)
7. 개인정보처리방침(`/privacy`), Play 데이터 보안 양식, App Store 개인정보 라벨 갱신
