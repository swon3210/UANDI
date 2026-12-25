import { getRequestConfig } from 'next-intl/server';
import { DEFAULT_LOCALE, isLocale } from '@/lib/locale';
import { loadMessages } from './messages';

/**
 * next-intl 서버 설정 — 로케일은 `app/[locale]` 세그먼트에서 온다(`getLocaleFromParams`).
 * 어느 언어를 보여 줄지는 middleware 가 쿠키(uandi-locale) → Accept-Language → 'ko' 로 골라 내부 rewrite 한다.
 * 여기서 쿠키·헤더를 읽으면 모든 화면이 요청마다 서버에서 다시 그려지므로 읽지 않는다.
 * next.config.ts 의 createNextIntlPlugin 이 이 파일을 가리킨다.
 */
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = isLocale(requested) ? requested : DEFAULT_LOCALE;

  return {
    locale,
    messages: await loadMessages(locale),
  };
});
