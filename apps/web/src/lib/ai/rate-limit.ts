import dayjs from 'dayjs';
import { adminDb } from './firebase-admin';

const DAILY_LIMIT = 50;

function usageDocRef(coupleId: string) {
  return adminDb().collection('couples').doc(coupleId).collection('meta').doc('aiUsage');
}

/** 사용량 집계 날짜. 서버(UTC) 날짜라 한국 시간 오전 9시에 바뀐다. */
function usageDate(): string {
  return dayjs().format('YYYY-MM-DD');
}

/**
 * 커플 단위 일일 AI 사용량을 확인하고 카운터를 증가시킨다.
 * 한도 초과 시 false를 반환한다.
 * 읽기와 쓰기를 트랜잭션으로 묶어, 동시에 들어온 요청이 같은 값을 읽고 한도를 넘기는 일을 막는다.
 */
export async function checkAndIncrementUsage(coupleId: string): Promise<boolean> {
  const today = usageDate();
  const docRef = usageDocRef(coupleId);

  return adminDb().runTransaction(async (tx) => {
    const data = (await tx.get(docRef)).data();
    const count = data?.date === today && typeof data.count === 'number' ? data.count : 0;
    if (count >= DAILY_LIMIT) return false;
    tx.set(docRef, { date: today, count: count + 1 });
    return true;
  });
}

/**
 * 방금 차감한 사용량 1회를 되돌린다. AI 호출이 전부 실패해 사용자가 아무것도 얻지 못했을 때 쓴다.
 * 날짜가 바뀌었거나 이미 0이면 아무것도 하지 않는다. 환불 실패는 요청 결과에 영향을 주지 않는다.
 */
export async function refundUsage(coupleId: string): Promise<void> {
  const today = usageDate();
  const docRef = usageDocRef(coupleId);

  try {
    await adminDb().runTransaction(async (tx) => {
      const data = (await tx.get(docRef)).data();
      if (data?.date !== today || typeof data.count !== 'number' || data.count <= 0) return;
      tx.set(docRef, { date: today, count: data.count - 1 });
    });
  } catch (error) {
    console.error('[rate-limit] 사용량 환불 실패:', error);
  }
}
