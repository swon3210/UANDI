import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { isLocale, type Locale } from '@/lib/locale';

/** `app/[locale]` 아래 페이지·레이아웃이 받는 params (Next 생성 타입에 맞춰 string 으로 받는다) */
export type LocaleParams = Promise<{ locale: string }>;

/**
 * `[locale]` 세그먼트를 읽어 next-intl 서버 함수가 쓸 로케일로 등록한다.
 * 쿠키·헤더를 읽지 않아 페이지가 빌드 때 미리 만들어진다(docs/10-i18n.md 「언어별 정적 화면」).
 * 레이아웃과 페이지는 따로 렌더되므로, 서버에서 번역을 쓰는 쪽이 각자 불러야 한다.
 */
export async function getLocaleFromParams(params: LocaleParams): Promise<Locale> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  return locale;
}
