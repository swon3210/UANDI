import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions/v2';
import { loadUserTokenDocs, sendAndPrune } from './fcmTokens';
import { APP_NAME, loadUserLocale } from './push-i18n';
import { markCoupleRecorded } from './engagementPush';
import {
  affectedScopeIds,
  budgetAlertMonthKey,
  buildBudgetAlertBody,
  computeScopeStatuses,
  decideBudgetAlerts,
  monthlyBudgetForItem,
  TOTAL_SCOPE,
  type AlertCategory as Category,
  type AlertEntry as Entry,
  type AnnualPlanItem,
  type BudgetAlert,
} from './budget-alert-core';
import { monthRuleOf, seoulMonthPeriodOf } from './month-period-core';

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();

/**
 * 이미 알린 단계를 남기는 상태 문서 (docs/pages/inner/cashbook-notifications.md 「발송 기록」).
 * months['YYYY-MM'][scopeId] = 그 달에 그 범위로 마지막에 알린 단계.
 */
function alertStateRef(coupleId: string) {
  return db.doc(`couples/${coupleId}/meta/budgetAlerts`);
}

/**
 * 알릴 범위를 정하고 같은 트랜잭션에서 기록한다. 일괄 추가로 트리거 여러 개가 동시에 돌아도
 * 같은 단계는 한 트리거만 가져간다(나머지는 재시도 때 이미 기록된 단계를 읽고 빈 배열을 받는다).
 * 기록을 먼저 남기고 보내므로, 발송이 실패하면 그 단계 알림은 다시 가지 않는다(중복보다 누락을 택했다).
 */
async function claimAlerts(
  coupleId: string,
  monthKey: string,
  statuses: ReturnType<typeof computeScopeStatuses>,
  scopeIds: string[]
): Promise<BudgetAlert[]> {
  const ref = alertStateRef(coupleId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const months =
      (snap.get('months') as Record<string, Record<string, unknown>> | undefined) ?? {};
    const { alerts, nextNotified } = decideBudgetAlerts(statuses, scopeIds, months[monthKey] ?? {});
    if (nextNotified) {
      tx.set(
        ref,
        {
          months: { [monthKey]: nextNotified },
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }
    return alerts;
  });
}

export const onCashbookEntryCreated = onDocumentCreated(
  {
    document: 'couples/{coupleId}/cashbookEntries/{entryId}',
    region: 'asia-northeast3',
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const data = snap.data() as Entry & {
      createdBy: string;
      date: admin.firestore.Timestamp;
      autoRecord?: unknown;
    };

    const { coupleId, entryId } = event.params as { coupleId: string; entryId: string };

    // 미입력 리마인더용 「마지막 기록일」 갱신 — 수입·지출 모두 기록으로 친다
    // (docs/pages/inner/cashbook-engagement-push.md). 실패해도 던지지 않는다.
    await markCoupleRecorded(coupleId, data);

    if (data.type !== 'expense') return;

    const createdBy = data.createdBy;

    // 한 달 시작일 설정(couples/{id}.monthStart)에 따라 이 지출이 든 기간과 예산 달을 정한다
    // (docs/pages/inner/cashbook-month-start-day.md).
    const coupleData = (await db.doc(`couples/${coupleId}`).get()).data();
    if (!coupleData) {
      logger.warn('budgetAlert couple doc missing', { coupleId });
      return;
    }
    const {
      year,
      month,
      start: monthStart,
      end: monthEnd,
    } = seoulMonthPeriodOf(data.date.toDate(), monthRuleOf(coupleData));

    logger.info('budgetAlert triggered', {
      coupleId,
      entryId,
      category: data.category,
      amount: data.amount,
      year,
      month,
    });

    const [entriesSnap, categoriesSnap, planSnap] = await Promise.all([
      db
        .collection(`couples/${coupleId}/cashbookEntries`)
        .where('date', '>=', monthStart)
        .where('date', '<', monthEnd)
        .get(),
      db.collection(`couples/${coupleId}/cashbookCategories`).get(),
      db.collection(`couples/${coupleId}/annualPlans`).where('year', '==', year).get(),
    ]);

    if (planSnap.empty) {
      logger.info('budgetAlert skip: no annual plan for year', { coupleId, year });
      return;
    }

    const planId = planSnap.docs[0].id;
    const itemsSnap = await db.collection(`couples/${coupleId}/annualPlans/${planId}/items`).get();

    const queriedEntries = entriesSnap.docs.map((d) => ({ ...(d.data() as Entry), id: d.id }));
    const beforeEntries = queriedEntries.filter((e) => e.id !== entryId);
    // Firestore consistency 타이밍 이슈로 신규 엔트리가 쿼리에 누락될 수 있어 명시적으로 포함한다.
    const afterEntries: Entry[] = [...beforeEntries, { ...data, id: entryId } as Entry];
    const categories = categoriesSnap.docs.map(
      (d) => ({ ...(d.data() as Omit<Category, 'id'>), id: d.id }) as Category
    );
    const items = itemsSnap.docs.map((d) => d.data() as AnnualPlanItem);
    const expenseItems = items.filter((i) => i.group === 'expense');

    const statuses = computeScopeStatuses(afterEntries, expenseItems, categories, month);
    // 이 지출이 건드리는 범위만 본다: 본인 카테고리, (자식이면) 부모 카테고리, 전체.
    const scopeIds = affectedScopeIds(data.category, categories);

    logger.info('budgetAlert statuses', {
      categoryCount: categories.length,
      expenseItemCount: expenseItems.length,
      entriesCount: afterEntries.length,
      scopeIds,
      statuses: Object.fromEntries(statuses),
      expenseItemDiag: expenseItems.map((i) => ({
        categoryId: i.categoryId,
        monthlyAmount: monthlyBudgetForItem(i, month),
        categoryName: categories.find((c) => c.id === i.categoryId)?.name ?? null,
      })),
    });

    // 걸린 범위가 하나도 없으면 상태 문서를 읽지 않는다(대부분의 지출이 여기서 끝난다).
    if (!scopeIds.some((id) => (statuses.get(id)?.stage ?? 'safe') !== 'safe')) {
      logger.info('budgetAlert nothing over threshold', { coupleId, entryId });
      return;
    }

    // 정책: 범위마다 한 달에 단계(80%·100%)별로 한 번만 알린다. 이미 알린 단계는 상태 문서로 판단한다
    // (before/after 비교로는 내역 나누기·삭제 후 재입력을 구분할 수 없다).
    const monthKey = budgetAlertMonthKey(year, month);
    let alerts: BudgetAlert[];
    try {
      alerts = await claimAlerts(coupleId, monthKey, statuses, scopeIds);
    } catch (err) {
      logger.error('budgetAlert claim failed', {
        coupleId,
        entryId,
        monthKey,
        error: err instanceof Error ? err.message : String(err),
      });
      return;
    }

    if (alerts.length === 0) {
      logger.info('budgetAlert already notified', { coupleId, entryId, monthKey });
      return;
    }

    logger.info('budgetAlert alerts claimed', { coupleId, entryId, monthKey, alerts });

    const labelOf = (scopeId: string) =>
      scopeId === TOTAL_SCOPE ? '' : (categories.find((c) => c.id === scopeId)?.name ?? '');
    const lead = alerts[0];

    const memberUids: string[] = (coupleData.memberUids as string[] | undefined) ?? [];

    logger.info('budgetAlert recipients', {
      memberUidCount: memberUids.length,
      createdBy,
    });

    for (const uid of memberUids) {
      const isSelf = uid === createdBy;

      const settingsDoc = await db.doc(`users/${uid}/settings/notifications`).get();
      const settings = settingsDoc.data();
      if (settings && settings.budgetWarning?.enabled === false) {
        logger.info('budgetAlert skip: budgetWarning disabled', { uid, isSelf });
        continue;
      }

      const tokenDocs = await loadUserTokenDocs(db, uid);

      if (tokenDocs.length === 0) {
        logger.info('budgetAlert skip: no FCM tokens', { uid, isSelf });
        continue;
      }
      const locale = await loadUserLocale(db, uid);

      // 지출 한 건당 푸시는 한 건 — 여러 범위가 걸리면 가장 심한 것 + "외 N개"로 합친다.
      const text = buildBudgetAlertBody(alerts, labelOf, locale);
      if (!text) continue;
      try {
        const mine = locale === 'en' ? '[My spending]' : '[내 지출]';
        const body = isSelf ? `${mine} ${text}` : text;
        // 발송 후 무효 토큰은 자동 정리된다(sendAndPrune).
        const res = await sendAndPrune(messaging, tokenDocs, {
          notification: {
            title: APP_NAME[locale],
            body,
          },
          data: {
            click_action: '/inner/cashbook',
            scopeId: lead.scopeId,
            threshold: lead.stage,
            otherCount: String(alerts.length - 1),
            recipient: isSelf ? 'self' : 'partner',
          },
        });
        logger.info('budgetAlert FCM sent', {
          uid,
          isSelf,
          alertCount: alerts.length,
          successCount: res?.successCount,
          failureCount: res?.failureCount,
        });
      } catch (err) {
        logger.error('budgetAlert FCM send failed', { uid, isSelf, err });
      }
    }
  }
);
