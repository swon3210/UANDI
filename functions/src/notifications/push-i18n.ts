import type * as admin from 'firebase-admin';

/**
 * 푸시 문구 언어 (docs/10-i18n.md 「푸시 알림」).
 * 받는 사람의 users/{uid}.locale 을 따른다. 웹이 로그인할 때 보고 있는 언어를 이 필드에 남기고,
 * 설정 → 언어를 바꾸면 갱신한다. 없으면 한국어.
 */
export type PushLocale = 'ko' | 'en';

export async function loadUserLocale(
  db: admin.firestore.Firestore,
  uid: string
): Promise<PushLocale> {
  const snap = await db.doc(`users/${uid}`).get();
  return snap.get('locale') === 'en' ? 'en' : 'ko';
}

/** 알림 제목에 쓰는 앱 이름 */
export const APP_NAME: Record<PushLocale, string> = {
  ko: '말랑 가계부',
  en: 'Malang Budget',
};

/**
 * 푸시 문구의 금액 표기. 금액은 커플 통화의 최소 단위 정수다(docs/11-multi-currency.md).
 * 한국어 + 원화만 "12,000원", 그 외는 "$12.50"·"₩12,000" 같은 통화 기호 표기.
 */
export function formatPushAmount(minor: number, currency: string, locale: PushLocale): string {
  if (currency === 'KRW' && locale === 'ko')
    return `${Math.round(minor).toLocaleString('ko-KR')}원`;
  const format = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ko-KR', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  });
  const exponent = format.resolvedOptions().maximumFractionDigits ?? 0;
  return format.format(Math.round(minor) / 10 ** exponent);
}

/** couples/{id}.currency — 없으면 원화 */
export function coupleCurrency(data: admin.firestore.DocumentData | undefined): string {
  const currency = data?.currency;
  return typeof currency === 'string' && /^[A-Z]{3}$/.test(currency) ? currency : 'KRW';
}
