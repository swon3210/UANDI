import { useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { defaultForecastKey } from '@/utils/forecast';

const PARAM = 'date';

/**
 * 현금흐름에서 고른 날. 주소의 `?date=YYYY-MM-DD`가 원본이라 새로고침하거나 말랑이에 다녀와도 남는다.
 * 형식·범위 검사는 `viewForecast`가 한다(어긋나면 기본 날짜).
 * 명세: docs/pages/inner/cashbook-forecast.md 「날짜 고르기」
 */
export function useForecastDate(today: Date): [string | null, (key: string) => void] {
  const selected = useSearchParams().get(PARAM);

  const select = useCallback(
    (key: string) => {
      const url = new URL(window.location.href);
      if (key === defaultForecastKey(today)) url.searchParams.delete(PARAM);
      else url.searchParams.set(PARAM, key);
      // router.replace는 서버 왕복이 있어 날짜를 연달아 누르면 늦다. Next.js가 useSearchParams와 맞춰 준다.
      window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    },
    [today]
  );

  return [selected, select];
}
