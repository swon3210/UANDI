import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions/v2';
import { loadUserTokenDocs, sendAndPrune, type TokenDoc } from './fcmTokens';
import { dateKey, seoulToday } from './recurrence-core';
import {
  buildReminderBody,
  buildSummaryBody,
  isSummaryDay,
  recordedOnAfterEntry,
  reminderLookupDates,
  summarizeWeek,
  summaryWeekRange,
  type WeekEntry,
} from './engagement-core';
import { APP_NAME, coupleCurrency, loadUserLocale, type PushLocale } from './push-i18n';

// 미입력 리마인더 · 주간 요약 푸시 (docs/pages/inner/cashbook-engagement-push.md)

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();

/** 리마인더 클릭 → 내역 추가 시트가 바로 열리는 딥링크(history 페이지가 quickAdd=1 을 읽는다) */
const REMINDER_LINK = '/inner/cashbook/history?quickAdd=1';
const SUMMARY_LINK = '/inner/cashbook';

type SettingKey = 'inactivityReminder' | 'weeklySummary';
type Recipient = { uid: string; tokens: TokenDoc[]; locale: PushLocale };

function markerRef(coupleId: string): admin.firestore.DocumentReference {
  return db.doc(`couples/${coupleId}/meta/engagementPushes`);
}

/**
 * 내역이 생성될 때 couples/{id}.lastRecordedOn 을 서울 기준 오늘로 갱신한다(이미 오늘이면 쓰지 않음).
 * onCashbookEntryCreated(budgetAlert) 맨 앞에서 부른다. 실패해도 예산 알림을 막지 않도록 던지지 않는다.
 */
export async function markCoupleRecorded(
  coupleId: string,
  entry: { autoRecord?: unknown }
): Promise<void> {
  try {
    if (entry.autoRecord != null) return; // 문서 읽기 전에 걸러 읽기 1회를 아낀다
    const coupleRef = db.doc(`couples/${coupleId}`);
    const snap = await coupleRef.get();
    if (!snap.exists) return;
    const next = recordedOnAfterEntry(
      snap.get('lastRecordedOn') as string | undefined,
      entry,
      new Date()
    );
    if (next == null) return;
    await coupleRef.update({ lastRecordedOn: next });
  } catch (err) {
    logger.error('markCoupleRecorded failed', { coupleId, err });
  }
}

/** 커플 멤버 중 해당 알림이 켜져 있고(미지정=켜짐) 토큰이 있는 사람들 */
async function loadRecipients(memberUids: string[], key: SettingKey): Promise<Recipient[]> {
  const out: Recipient[] = [];
  for (const uid of memberUids) {
    const settingsSnap = await db.doc(`users/${uid}/settings/notifications`).get();
    if (settingsSnap.data()?.[key]?.enabled === false) continue;
    const tokens = await loadUserTokenDocs(db, uid);
    if (tokens.length === 0) continue;
    out.push({ uid, tokens, locale: await loadUserLocale(db, uid) });
  }
  return out;
}

async function sendTo(
  recipients: Recipient[],
  kind: SettingKey,
  clickAction: string,
  bodyFor: (locale: PushLocale) => string | null,
  logContext: Record<string, unknown>
): Promise<void> {
  for (const { uid, tokens, locale } of recipients) {
    const body = bodyFor(locale);
    if (!body) continue;
    try {
      // 발송 후 무효 토큰은 자동 정리된다(sendAndPrune).
      const res = await sendAndPrune(messaging, tokens, {
        notification: { title: APP_NAME[locale], body },
        data: { click_action: clickAction, kind },
      });
      logger.info('engagementPush FCM sent', {
        ...logContext,
        kind,
        uid,
        successCount: res?.successCount,
        failureCount: res?.failureCount,
      });
    } catch (err) {
      logger.error('engagementPush FCM send failed', { ...logContext, kind, uid, err });
    }
  }
}

/**
 * 주간 요약 패스(일요일). 이번 주에 기록한 커플에게 지출 합계를 보낸다.
 * 반환: 이번 주 요약을 보낸(또는 이미 보낸) 커플 id — 같은 날 리마인더를 건너뛰는 데 쓴다.
 */
async function runSummaryPass(today: Date): Promise<Set<string>> {
  const summarized = new Set<string>();
  const { weekKey, start, end } = summaryWeekRange(today);

  // 이번 주에 한 번이라도 기록한 커플만 (요약 필드 조회 — 내역 전체 스캔 회피)
  const couplesSnap = await db.collection('couples').where('lastRecordedOn', '>=', weekKey).get();
  logger.info('engagementPush summary start', { weekKey, candidateCount: couplesSnap.size });

  for (const coupleDoc of couplesSnap.docs) {
    const coupleId = coupleDoc.id;
    try {
      const markerSnap = await markerRef(coupleId).get();
      if (markerSnap.get('lastSummaryWeek') === weekKey) {
        summarized.add(coupleId);
        continue;
      }

      const memberUids = (coupleDoc.get('memberUids') as string[] | undefined) ?? [];
      if (memberUids.length === 0) continue;

      const [entriesSnap, savingSnap] = await Promise.all([
        db
          .collection(`couples/${coupleId}/cashbookEntries`)
          .where('date', '>=', admin.firestore.Timestamp.fromDate(start))
          .where('date', '<', admin.firestore.Timestamp.fromDate(end))
          .get(),
        db
          .collection(`couples/${coupleId}/cashbookCategories`)
          .where('subGroup', '==', 'saving')
          .get(),
      ]);
      const summary = summarizeWeek(
        entriesSnap.docs.map((d) => d.data() as WeekEntry),
        new Set(savingSnap.docs.map((d) => d.get('name') as string))
      );
      if (summary.expenseCount === 0) continue;

      const recipients = await loadRecipients(memberUids, 'weeklySummary');
      if (recipients.length === 0) continue;

      const currency = coupleCurrency(coupleDoc.data());
      await sendTo(
        recipients,
        'weeklySummary',
        SUMMARY_LINK,
        (locale) => buildSummaryBody(summary, currency, locale),
        { coupleId, weekKey }
      );
      await markerRef(coupleId).set(
        { lastSummaryWeek: weekKey, updatedAt: admin.firestore.FieldValue.serverTimestamp() },
        { merge: true }
      );
      summarized.add(coupleId);
    } catch (err) {
      logger.error('engagementPush summary couple failed', { coupleId, err });
    }
  }

  return summarized;
}

/** 미입력 리마인더 패스(매일). 마지막 기록 후 3일째·7일째인 커플에게 한 번씩 보낸다. */
async function runReminderPass(today: Date, skipCoupleIds: Set<string>): Promise<void> {
  const todayStr = dateKey(today);

  for (const { stage, recordedOn } of reminderLookupDates(today)) {
    const couplesSnap = await db
      .collection('couples')
      .where('lastRecordedOn', '==', recordedOn)
      .get();
    logger.info('engagementPush reminder start', {
      today: todayStr,
      stage,
      candidateCount: couplesSnap.size,
    });

    for (const coupleDoc of couplesSnap.docs) {
      const coupleId = coupleDoc.id;
      if (skipCoupleIds.has(coupleId)) continue; // 오늘 주간 요약을 받은 커플 — 하루 한 통
      try {
        const markerSnap = await markerRef(coupleId).get();
        if (markerSnap.get('lastReminderOn') === todayStr) continue;

        const memberUids = (coupleDoc.get('memberUids') as string[] | undefined) ?? [];
        const recipients = await loadRecipients(memberUids, 'inactivityReminder');
        if (recipients.length === 0) continue;

        await sendTo(
          recipients,
          'inactivityReminder',
          REMINDER_LINK,
          (locale) => buildReminderBody(stage, locale),
          { coupleId, stage }
        );
        await markerRef(coupleId).set(
          { lastReminderOn: todayStr, updatedAt: admin.firestore.FieldValue.serverTimestamp() },
          { merge: true }
        );
      } catch (err) {
        logger.error('engagementPush reminder couple failed', { coupleId, stage, err });
      }
    }
  }
}

export const engagementPush = onSchedule(
  {
    schedule: 'every day 20:30',
    timeZone: 'Asia/Seoul',
    region: 'asia-northeast3',
    timeoutSeconds: 540,
  },
  async () => {
    const today = seoulToday(new Date());

    let summarized = new Set<string>();
    if (isSummaryDay(today)) {
      try {
        summarized = await runSummaryPass(today);
      } catch (err) {
        // 요약이 통째로 실패해도 리마인더는 보낸다
        logger.error('engagementPush summary pass failed', { err });
      }
    }

    await runReminderPass(today, summarized);
  }
);
