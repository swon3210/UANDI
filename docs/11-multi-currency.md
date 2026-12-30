# 다통화 (i18n 범위 B)

> 상태: 구현 (2026-12-01). 범위 A(`docs/10-i18n.md`)는 UI 문구만 번역하고 금액은 원화 고정이었다.
> 범위 B 는 해외에 사는 커플이 자기 통화로 가계부를 쓰게 한다.

## 1. 결정 사항

| 항목               | 결정                                                                                  | 이유                                                                         |
| ------------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 통화를 정하는 단위 | **커플 단위** `couples/{id}.currency`                                                 | 가계부는 둘이 같이 쓴다. 내역·예산·현금흐름이 한 통화라 합계가 단순하다      |
| 지원 통화          | KRW·USD·EUR·JPY·GBP·CAD·AUD                                                           | 표기는 `Intl.NumberFormat` 이 통화별로 처리해 목록을 늘려도 비용이 거의 없다 |
| 정하는 시점        | 새 커플을 만들 때. 한국어 화면은 묻지 않고 KRW, 그 외 언어는 통화 선택 시트(기본 USD) | 지금 유저 대부분인 한국 유저에게 단계를 늘리지 않는다                        |
| 변경               | **내역이 하나도 없을 때만** 가계부 설정에서 바꾼다                                    | 기록 중간에 통화가 바뀌면 12,000원이 $12,000으로 보인다. 환산은 하지 않는다  |
| 언어와의 관계      | **독립**                                                                              | 미국의 한국인 부부 = 한국어 + USD, 한국의 외국인 부부 = 영어 + KRW           |
| 기존 커플          | `currency` 필드가 없으면 KRW                                                          | 마이그레이션 없음                                                            |

범위 밖: 내역별 통화·환율 환산, 재테크(환테크·자산 배분 — 원화 기준이고 main 에서 막혀 있음).

## 2. 금액 저장 — 통화 최소 단위 정수

모든 금액 필드(`cashbookEntries.amount`, 연간 플랜 `monthlyAmounts`, 정기 일정 `expectedAmount`, 현금흐름 시작 잔액 등)는
**그 커플 통화의 최소 단위 정수**로 저장한다.

| 통화                    | 소수 자릿수(exponent) | 화면 $12.50 / ₩12,000 의 저장값 |
| ----------------------- | --------------------- | ------------------------------- |
| KRW, JPY                | 0                     | 12000                           |
| USD, EUR, GBP, CAD, AUD | 2                     | 1250                            |

- KRW 는 exponent 0 이라 **기존 데이터는 그대로**다. 지금의 "원 단위 정수"가 이 규칙의 KRW 경우일 뿐이다.
- 앱 내부의 합산·비교·차트 계산은 정수끼리 한다(부동소수 오차 없음). 단위 변환은 **입력과 표시 두 경계에서만** 한다.

## 3. 구성

### 3.1 공용 유틸 — `@uandi/cashbook-core` (`utils/money.ts`)

`CURRENCIES`, `isCurrencyCode`, `currencyExponent`, `toMinorUnits`/`fromMinorUnits`, `currencySymbol`, `currencyName`(Intl.DisplayNames),
`formatMoney`(ko+KRW 만 "12,000원", 그 외 Intl), `formatSignedMoney`, `formatMoneyCompact`(ko+KRW 만/억, 그 외 Intl compact).
`packages/ui` 는 `@uandi/cashbook-core/utils/money` 를 서브패스로 가져온다(firebase 의존 없이).

### 3.2 web

- **현재 통화**: `hooks/useCurrency.ts` 가 커플 문서의 `currency` 를 읽는다(`useCoupleSettings` — 한 달 시작일과 함께 한 번, TanStack Query, staleTime ∞).
  `components/CurrencyScope`(providers)가 렌더 전에 `lib/currency.ts` 의 `setActiveCurrency` 로 맞추고, 통화가 바뀌면 하위 트리를 다시 그린다.
  `@/utils/currency` 의 `formatCurrency`·`formatAmount`·`formatCurrencyMan` 은 `getActiveLocale()` 과 `getActiveCurrency()` 를 함께 읽어 호출부는 그대로다.
- **단위까지 붙인 축약 금액**: `formatMoneyShort()` — ko+KRW "1,235만원", 그 외 "$1.2K". `{amount}원` 메시지로 감싸지 않는다.
  입력칸 옆 단위는 `formatCurrencyUnit()` (ko+KRW "원", 그 외 통화 코드).
- **금액 입력**:
  - 단일 폼 필드: `MoneyInput`(packages/ui) — 화면은 주 단위, 값은 최소 단위. KRW 는 기호 없이 기존 화면 그대로.
    내역 입력·연간 플랜 항목·정기 일정 예상 금액·현금흐름 시작 잔액(음수 허용).
  - 직접 그리는 그리드(예산 월별·평균·일괄 수정·균등 채우기): `formatAmountInput`/`amountInputDraft`/`parseAmountInput`/`amountInputMode`.
- **차트**(packages/ui inner): `currency` props(기본 KRW), `lib/money-format.ts`.
- **온보딩**: 새 커플 만들기 — ko 는 KRW 로 바로, 그 외는 `CurrencyPickerSheet` 로 고른 뒤 `createCouple(uid, name, currency)`.
- **가계부 설정**: `CurrencySettingRow` — 내역이 있거나 아직 모르면 잠그고 이유를 안내한다.

### 3.3 서버

- AI 거래 파싱(`/api/ai/parse-entries`): 서버가 커플 통화를 읽어(`lib/ai/couple-currency.ts`) 금액 규칙을 통화별로 쓰고,
  모델이 준 주 단위 금액을 `toMinorUnits` 로 바꾼다.
- AI 분석(카테고리 분석·지출 분석): 프롬프트 금액을 `formatMoney(n, { locale: 'ko', currency })` 로 적는다.
  (현금흐름 AI 예측은 2026-12 현금흐름 개편으로 제거 — `pages/inner/cashbook-forecast.md`. 프롬프트·응답 언어 자체는 i18n Phase 3)
- Cloud Functions 정기 지출 푸시: 금액을 커플 통화로 표기한다. Functions 는 수동 배포(`firebase deploy --only functions`).

## 4. 테스트

- E2E `e2e/specs/multi-currency.spec.ts` — USD 입력(12.5 → 1250 저장, `-$12.50` 표시)·센트 표시·수정 폼 값,
  가계부 설정 통화 변경(내역 없음)·잠금(내역 있음), 온보딩 ko(KRW 자동)·en(EUR 선택).
- 기존 KRW 화면은 가계부·예산 위저드·연간 플랜·현금흐름·대시보드·온보딩 스펙이 회귀를 잡는다.
- 단위 테스트 `packages/cashbook-core/src/utils/__tests__/money.test.ts`.
