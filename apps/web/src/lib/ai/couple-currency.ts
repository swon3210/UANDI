import { DEFAULT_CURRENCY, isCurrencyCode, type CurrencyCode } from '@uandi/cashbook-core';
import { adminDb } from './firebase-admin';

/** 커플 가계부 통화(서버, Admin SDK). 필드가 없는 기존 커플은 KRW — docs/11-multi-currency.md */
export async function getCoupleCurrencyAdmin(coupleId: string): Promise<CurrencyCode> {
  const snap = await adminDb().collection('couples').doc(coupleId).get();
  const currency = snap.get('currency');
  return isCurrencyCode(currency) ? currency : DEFAULT_CURRENCY;
}
