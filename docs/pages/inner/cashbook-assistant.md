# 페이지 명세: 말랑이 대화 (가계부 어시스턴트)

> **상태: 초안.** 「말랑이가 쓰는 인터페이스」는 구현돼 있다(2026-12-02). 「대화 UI」와 「동작 정책」은 아직
> 정하는 중이고, 정해지면 이 문서에 화면 구성·컴포넌트·E2E 시나리오를 적은 뒤 구현한다.

## 목적

지금의 내역 추가 흐름(빠른 추가 시트 → 미리보기 시트)을 **말랑이와의 대화**로 바꾼다.
대화는 목적이 아니라 수단이다 — 가계부를 더 쉽고 간편하게 쓰게 하는 것이 목적이다.

## 말랑이가 하는 일

| 동작           | 내용                                                                              |
| -------------- | --------------------------------------------------------------------------------- |
| 요청 검사      | 프롬프트 인젝션 같은 악의적인 요청인지 먼저 검사하고, 그런 요청은 처리하지 않는다 |
| 페이지 이동    | 필요한 파라미터(기간·카테고리 등)를 붙여 가계부 페이지로 이동한다                 |
| 내역 추가      | 대화·사진·PDF에서 내역을 읽어 추가한다. 중복 의심 내역이 있으면 알려 준다         |
| 파일 종류 알림 | 파일로 내역 추가를 요청하면 카드 내역인지 계좌 내역인지 판별해 알려 준다          |
| 카테고리       | 카테고리를 추가·수정한다                                                          |
| AI 설정        | AI 프롬프트 설정값(분류 규칙·송금 키워드 등, `/settings/ai`)을 수정한다           |
| 예산           | 대화로 예산을 하나씩 정한다                                                       |

## 말랑이가 쓰는 인터페이스

말랑이는 화면과 **같은 함수**로 가계부를 다룬다. 모델이 만든 인자는 아래 스키마로 검증한 뒤에만 쓴다.
보안 규칙이 필드를 검사하지 않으므로(`couples/*/cashbookEntries` 등은 멤버 여부만 본다) 이 검증이 유일한 방어선이다.

실행 위치는 **브라우저**다. 모델 호출만 서버(API Route)에서 하고, 모델이 고른 동작은 브라우저가 기존 서비스로
실행한다. 가계부 쓰기가 원래 클라이언트 SDK + 보안 규칙으로 이뤄지고, 페이지 이동과 첨부 처리(압축·PDF 렌더링)도
브라우저의 일이기 때문이다.

| 동작             | 인자 검증                         | 실행                                          | 위치                                                    |
| ---------------- | --------------------------------- | --------------------------------------------- | ------------------------------------------------------- |
| 페이지 이동      | `cashbookDestinationSchema`       | `hrefForDestination`                          | `lib/cashbook-routes.ts`                                |
| 내역 파싱(서버)  | `parseEntriesInputSchema`         | `runParseEntries`                             | `lib/ai/parse-entries-run.ts`                           |
| 중복 검사        | —                                 | `findEntryDuplicates`                         | `services/cashbook.ts`                                  |
| 내역 저장        | `entryDraftSchema`                | `addEntryDrafts`                              | `utils/cashbook-entry-draft.ts`, `services/cashbook.ts` |
| 카테고리 추가    | `categoryDraftSchema`             | `buildNewCategory` → `addCategory`            | `utils/cashbook-category-draft.ts`                      |
| 카테고리 수정    | `CategoryUpdate`                  | `findCategoryNameConflict` → `updateCategory` | `services/cashbook-categories.ts`                       |
| AI 설정 수정     | `aiPreferencesSchema`             | `fetchAiPreferences` → `saveAiPreferences`    | `services/ai-preferences.ts`                            |
| 예산 하나 정하기 | 금액 0 ~ `BUDGET_AMOUNT_MAX` 정수 | `setCategoryBudget`                           | `services/annual-plan.ts`                               |

### 규칙

- **경로를 문자열로 받지 않는다.** 이동 대상은 `page` 값과 그 페이지의 파라미터로만 받는다
  (`cashbookDestinationSchema`). 가계부 밖이나 임의 URL로는 보낼 수 없다.
  가계부 경로·딥링크 쿼리는 `lib/cashbook-routes.ts`가 단일 기준점이고, 화면의 링크도 같은 함수로 만든다.
- **내역은 정해진 필드만 저장된다.** `addEntry`/`addEntries`는 `type·amount·category·description·date·createdBy`
  (+ 자동 기록의 `autoRecord`)만 문서에 쓴다. 넘긴 객체에 다른 키가 있어도 쓰이지 않는다.
- **카테고리 규칙 위반은 코드로 구분한다.** 서비스는 `CashbookCategoryError`(`code`: `DUPLICATE_NAME`,
  `PARENT_NOT_FOUND`, `PARENT_IS_CHILD`, `PARENT_GROUP_MISMATCH`, `CATEGORY_NOT_FOUND`)를 던진다.
  새 카테고리의 자리(구분·부모·정렬 순서)는 `placeNewCategory`가 정하고 카테고리 설정 화면도 이것을 쓴다.
- **예산 하나 정하기**는 그 해의 플랜·항목이 없으면 만든다. 월 평균이면 12개월을 같은 금액으로, 연간 총액이면
  12로 나눠(나머지는 12월) 채운다. 리비전은 만들지 않는다.

### 아직 없는 것 (기능 구현 때 더한다)

- 파일 종류 판별 결과: 파싱 응답은 `imageKindMismatch`(고른 종류와 다름)만 돌려준다. "카드 내역으로 보여요"라고
  알려 주려면 응답에 판별한 종류를 더해야 한다(`pages/05-ai-features.md` 기능 1).
- 요청 검사(프롬프트 인젝션)와 대화 API.
- 대화로 정한 예산을 "완료된 계획"으로 볼지 — 지금은 리비전이 1개 이상이어야 완료로 본다
  (`cashbook-annual-plan.md` 「중간에 나갔을 때」).

## 대화 UI

정하는 중.

## 관련 문서

- AI 파싱·사용량 제한: `pages/05-ai-features.md`
- 카테고리 체계: `pages/inner/cashbook-categories.md`
- 연간 예산: `pages/inner/cashbook-annual-plan.md`
- 내비게이션 트리: `.claude/rules/cashbook-navigation.md`
