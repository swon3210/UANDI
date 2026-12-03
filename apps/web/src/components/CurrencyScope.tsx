'use client';

import { Fragment, type ReactNode } from 'react';
import { setActiveCurrency } from '@/lib/currency';
import { useCurrency } from '@/hooks/useCurrency';

/**
 * 커플 가계부 통화를 순수 포맷 유틸(`@/utils/currency`)에 알린다 (docs/11-multi-currency.md).
 * 자식이 렌더되기 전에 값을 맞추고, 통화가 바뀌면(첫 로드에서 KRW → USD, 설정 변경) 하위 트리를 다시 그려
 * 이미 그려진 금액도 새 통화로 표기되게 한다. 오버레이(overlay-kit)는 열릴 때 다시 그려져 따로 처리하지 않는다.
 */
export function CurrencyScope({ children }: { children: ReactNode }) {
  const currency = useCurrency();
  setActiveCurrency(currency);
  return <Fragment key={currency}>{children}</Fragment>;
}
