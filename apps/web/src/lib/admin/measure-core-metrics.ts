import type { UserRecord } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import {
  byGroup,
  computeCoreMetrics,
  dayKey,
  seoulDay,
  splitEntries,
  type MetricBook,
} from '@/lib/admin/core-metrics';
import { adminAuth, adminDb } from '@/lib/ai/firebase-admin';
import type { CoreMetricsSnapshot } from '@/services/admin-metrics';

/**
 * 핵심 지표를 재서 오늘 날짜 문서에 저장한다(docs/pages/11-admin-metrics.md).
 * 내역에서는 작성 시각·작성자·자동 기록 여부만 가져온다(금액·메모·카테고리는 읽어 오지 않는다).
 */
export const SNAPSHOTS = 'coreMetricsSnapshots';

/** 한 번에 읽을 문서 수의 상한. 넘으면 재지 않는다 — 가계부별 요약 문서로 바꿀 때라는 신호다. */
const MAX_READS = 30_000;
const CONCURRENCY = 10;

/** 운영자에게 그대로 보여줘도 되는 실패 이유 */
export class MeasureError extends Error {}

async function mapInChunks<T, R>(items: T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += CONCURRENCY)
    out.push(...(await Promise.all(items.slice(i, i + CONCURRENCY).map(fn))));
  return out;
}

async function listAuthUsers(): Promise<UserRecord[]> {
  const users: UserRecord[] = [];
  let pageToken: string | undefined;
  do {
    const page = await adminAuth().listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

/** METRICS_EXCLUDE_EMAILS(쉼표 구분) — 우리·데모 계정. 공개 저장소라 이메일은 환경변수에 둔다. */
function getExcludedEmails(): string[] {
  const emails = (process.env.METRICS_EXCLUDE_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(emails)];
}

/**
 * uid → 마지막으로 앱을 연 날. 앱을 새로 불러올 때 남는 clientPlatforms(하루 한 번)만 보면 켜 둔 앱을 다시
 * 연 날이 빠지므로, 「최근 활동」이 쓰는 Auth 갱신 시각과 비교해 더 늦은 쪽을 쓴다.
 */
async function loadLastActiveDays(db: Firestore, uids: string[], authUsers: UserRecord[]) {
  const result: Record<string, number> = {};
  if (uids.length === 0) return result;
  const metadataByUid = new Map(authUsers.map((u) => [u.uid, u.metadata]));
  const docs = await db.getAll(...uids.map((uid) => db.collection('users').doc(uid)), {
    fieldMask: ['clientPlatforms'],
  });
  for (const d of docs) {
    const platforms = (d.get('clientPlatforms') ?? {}) as Record<
      string,
      FirebaseFirestore.Timestamp | undefined
    >;
    const meta = metadataByUid.get(d.id);
    const times = [
      ...Object.values(platforms).map((ts) => ts?.toMillis?.() ?? NaN),
      Date.parse(meta?.lastRefreshTime ?? ''),
      Date.parse(meta?.lastSignInTime ?? ''),
    ].filter(Number.isFinite);
    if (times.length > 0) result[d.id] = seoulDay(Math.max(...times));
  }
  return result;
}

export async function measureCoreMetrics(now = Date.now()): Promise<CoreMetricsSnapshot> {
  const db = adminDb();
  const [authUsers, coupleSnap] = await Promise.all([
    listAuthUsers(),
    db.collection('couples').select('memberUids', 'createdAt').get(),
  ]);

  const uidByEmail = new Map(authUsers.map((u) => [u.email?.toLowerCase(), u.uid]));
  const excludedEmails = getExcludedEmails();
  const excluded = new Set(excludedEmails.flatMap((email) => uidByEmail.get(email) ?? []));

  const allCouples = coupleSnap.docs.map((d) => ({
    entries: d.ref.collection('cashbookEntries'),
    memberUids: (d.get('memberUids') as string[] | undefined) ?? [],
    createdAtMs: (d.get('createdAt') as FirebaseFirestore.Timestamp | undefined)?.toMillis?.(),
  }));
  const isExcluded = (c: { memberUids: string[] }) => c.memberUids.some((uid) => excluded.has(uid));
  const couples = allCouples.filter((c) => !isExcluded(c));
  // 뺀 계정의 짝꿍도 함께 뺀다(가계부만 빠지고 사람은 남으면 「연결」 비율이 낮아진다)
  for (const uid of allCouples.filter(isExcluded).flatMap((c) => c.memberUids)) excluded.add(uid);

  const counts = await mapInChunks(
    couples,
    async (c) => (await c.entries.count().get()).data().count
  );
  const memberUids = [...new Set(couples.flatMap((c) => c.memberUids))];
  const reads = coupleSnap.size + memberUids.length + counts.reduce((a, b) => a + b, 0);
  if (reads > MAX_READS)
    throw new MeasureError(
      `읽을 문서가 ${reads.toLocaleString()}건이라 재지 않았어요. 한도는 ${MAX_READS.toLocaleString()}건이에요.`
    );

  const lastActiveDays = await loadLastActiveDays(db, memberUids, authUsers);
  const books: MetricBook[] = await mapInChunks(couples, async (c) => {
    const snap = await c.entries.select('createdAt', 'createdBy', 'autoRecord').get();
    const entries = snap.docs.map((d) => ({
      createdAtMs:
        (d.get('createdAt') as FirebaseFirestore.Timestamp | undefined)?.toMillis?.() ?? null,
      createdBy: d.get('createdBy') as string,
      autoRecord: d.get('autoRecord') != null,
    }));
    return {
      memberUids: c.memberUids,
      createdDay: c.createdAtMs == null ? null : seoulDay(c.createdAtMs),
      ...splitEntries(entries),
      lastActiveDays,
    };
  });

  const today = seoulDay(now);
  const userUids = authUsers.map((u) => u.uid).filter((uid) => !excluded.has(uid));
  const snapshot: CoreMetricsSnapshot = {
    date: dayKey(today),
    measuredAt: new Date(now).toISOString(),
    userCount: userUids.length,
    bookCount: byGroup(books, (list) => list.length),
    ...computeCoreMetrics({ userUids, books, today }),
    info: {
      reads,
      excludedUsers: excluded.size,
      unknownExcluded: excludedEmails.filter((email) => !uidByEmail.has(email)).length,
    },
  };
  await db.collection(SNAPSHOTS).doc(snapshot.date).set(snapshot);
  return snapshot;
}
