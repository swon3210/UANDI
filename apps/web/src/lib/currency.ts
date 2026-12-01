import { DEFAULT_CURRENCY, type CurrencyCode } from '@uandi/cashbook-core';

/**
 * 지금 보고 있는 커플의 통화 (docs/11-multi-currency.md).
 * `CurrencyScope` 가 커플 문서에서 읽어 렌더 전에 맞춘다. React 컴포넌트 안에서는 `useCurrency()` 를 쓰고,
 * 이 함수는 훅을 쓸 수 없는 순수 포맷 유틸(`@/utils/currency`)에서만 쓴다 — getActiveLocale 과 같은 역할.
 */
let activeCurrency: CurrencyCode = DEFAULT_CURRENCY;

export function getActiveCurrency(): CurrencyCode {
  return activeCurrency;
}

export function setActiveCurrency(currency: CurrencyCode) {
  activeCurrency = currency;
}
