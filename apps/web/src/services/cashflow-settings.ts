import { doc, getDoc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import dayjs from 'dayjs';
import { getDb } from '@/lib/firebase/config';
import type { CashflowSettings } from '@/types';

// 현금흐름 설정 — 커플 공동 (couples/{coupleId}/meta/cashflow 단일 문서)
// 명세: docs/pages/inner/cashbook-forecast.md 「잔액 기준점」
function cashflowSettingsDoc(coupleId: string) {
  return doc(getDb(), `couples/${coupleId}/meta/cashflow`);
}

export async function getCashflowSettings(coupleId: string): Promise<CashflowSettings | null> {
  const snap = await getDoc(cashflowSettingsDoc(coupleId));
  if (!snap.exists()) return null;
  const data = snap.data() as CashflowSettings & { currentCash?: number };

  // 레거시 마이그레이션: initialCash가 없고 currentCash(오늘 기준 현금)만 있던 문서는
  // 그 값을 시작 잔액으로 승계하고, 기준일은 마지막 설정 시점(updatedAt, 없으면 오늘)으로 본다.
  if (data.initialCash == null && data.currentCash != null) {
    return {
      ...data,
      initialCash: data.currentCash,
      initialDate: data.updatedAt ?? Timestamp.now(),
    };
  }
  return data;
}

/**
 * 잔액 기준점 저장 = (오늘, 금액). 오늘 적은 내역까지 반영된 잔액으로 본다.
 * merge 저장이라 레거시 필드는 건드리지 않는다(기준점이 있으면 레거시는 읽지 않는다).
 */
export async function setBalanceAnchor(
  coupleId: string,
  data: { amount: number; updatedBy: string; date?: Date }
): Promise<void> {
  await setDoc(
    cashflowSettingsDoc(coupleId),
    {
      coupleId,
      balanceAnchor: {
        amount: Math.round(data.amount),
        date: Timestamp.fromDate(
          dayjs(data.date ?? new Date())
            .startOf('day')
            .toDate()
        ),
        updatedBy: data.updatedBy,
        updatedAt: Timestamp.now(),
      },
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}
