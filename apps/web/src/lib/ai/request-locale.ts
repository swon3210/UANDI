import type { NextRequest } from 'next/server';
import { LOCALE_COOKIE, resolveLocale, type Locale } from '@/lib/locale';

/**
 * AI 응답 언어. 화면과 같은 규칙(쿠키 uandi-locale → Accept-Language → ko)으로 정해
 * 사용자가 보고 있는 언어로 답하게 한다 (docs/10-i18n.md 「AI 응답 언어」).
 */
export function getRequestLocale(req: NextRequest): Locale {
  return resolveLocale({
    cookieValue: req.cookies.get(LOCALE_COOKIE)?.value,
    acceptLanguage: req.headers.get('accept-language'),
  });
}

/** 프롬프트 규칙 줄 — 응답 언어. 사용자가 준 이름(카테고리·내역·태그)은 번역하지 않는다 */
export function responseLanguageRule(locale: Locale): string {
  return locale === 'en'
    ? '영어(English)로 작성. 단 카테고리 이름·내역 설명처럼 데이터로 받은 이름은 번역하지 말고 받은 그대로 쓴다'
    : '한국어로 작성';
}
