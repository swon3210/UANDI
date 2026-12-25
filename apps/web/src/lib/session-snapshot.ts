import { Timestamp } from 'firebase/firestore';
import { createStore, del, get, set, type UseStore } from 'idb-keyval';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { CASHBOOK_ROUTES } from '@/lib/cashbook-routes';
import type { User } from '@/types';

/**
 * 지난 화면 스냅샷 — 앱을 다시 열 때 서버 확인을 기다리는 동안 지난번에 본 화면을 먼저 보여 준다.
 * 이 기기(IndexedDB)에 내 users 문서와 탭 화면의 조회 결과를 한 건으로 함께 저장한다.
 * 규칙과 이유는 docs/12-session-snapshot.md. 저장할 조회를 늘리기 전에 그 문서의 기준을 먼저 본다.
 */

/** 배포마다 달라지는 값. 다른 버전이 남긴 데이터는 모양이 달라 화면을 깨뜨릴 수 있어 버린다 */
const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? 'local';
/** 이보다 오래된 데이터는 저장하지도 되살리지도 않는다 */
export const SNAPSHOT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const SNAPSHOT_KEY = 'current';

/** 이 페이지가 열린 시각. 이보다 먼저 받은 데이터는 스냅샷에서 되살린 것이다 */
const APP_STARTED_AT = Date.now();

export type SnapshotQuery = { key: QueryKey; data: unknown; updatedAt: number };
export type SessionSnapshot = { user: User; queries: SnapshotQuery[] };

/** 스냅샷에서 되살린 뒤 아직 서버에서 다시 받지 못한 데이터인가(조회 결과의 dataUpdatedAt 으로 판단) */
export function isRestoredData(dataUpdatedAt: number): boolean {
  return dataUpdatedAt < APP_STARTED_AT;
}

/** 스냅샷으로 시작해도 되는 화면. 탭 화면과, 거기로 바로 보내는 루트뿐이다 */
const RESTORABLE_PATHS: readonly string[] = [
  '/',
  CASHBOOK_ROUTES.dashboard,
  CASHBOOK_ROUTES.history,
  CASHBOOK_ROUTES.cashflow,
];

export function isRestorablePath(pathname: string): boolean {
  return RESTORABLE_PATHS.includes(pathname);
}

/** 커플 id 가 두 번째 조각인 조회 중 저장하는 것 */
const COUPLE_QUERY_NAMES: readonly unknown[] = [
  'cashbookCategories',
  'cashflowSettings',
  'coupleCurrency',
  'coupleMembers',
  'monthlyBudget',
];

/**
 * 저장할 조회인가. 지금 로그인한 사람·커플의 것만 고른다(로그아웃 뒤 다른 계정으로 들어와도 섞이지 않게).
 * 값을 근거로 자동으로 쓰거나 안내를 띄우는 조회(예산 플랜·항목, 지난 예측, 내역 유무 등)는 넣지 않는다.
 */
export function isSnapshotQuery(key: QueryKey, uid: string, coupleId: string): boolean {
  const [name, owner, kind] = key;
  if (name === 'cashbook-display-settings') return owner === uid;
  if (owner !== coupleId) return false;
  // 월(숫자)·기간 내역만. 중복 확인·카테고리 힌트용 조회는 매번 새로 받는다
  if (name === 'cashbookEntries') return typeof kind === 'number' || kind === 'range';
  if (name === 'cashbookPredictions') return kind === 'active';
  return COUPLE_QUERY_NAMES.includes(name);
}

// ── 직렬화: Firestore Timestamp 는 클래스라 그대로 저장하면 메서드를 잃는다 ──

const TIMESTAMP_TAG = '$timestamp';

function encode(value: unknown): unknown {
  if (value instanceof Timestamp) return { [TIMESTAMP_TAG]: [value.seconds, value.nanoseconds] };
  if (Array.isArray(value)) return value.map(encode);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]));
  }
  return value;
}

function decode(_key: string, value: unknown): unknown {
  if (value !== null && typeof value === 'object' && TIMESTAMP_TAG in value) {
    const [seconds, nanoseconds] = value[TIMESTAMP_TAG] as [number, number];
    return new Timestamp(seconds, nanoseconds);
  }
  return value;
}

export function serializeSnapshot(snapshot: SessionSnapshot, buildId = BUILD_ID): string {
  return JSON.stringify({ buildId, ...(encode(snapshot) as SessionSnapshot) });
}

/** 못 읽거나 다른 버전이 남긴 것이면 null */
export function parseSnapshot(
  raw: unknown,
  now = Date.now(),
  buildId = BUILD_ID
): SessionSnapshot | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw, decode) as SessionSnapshot & { buildId: string };
    if (parsed.buildId !== buildId || !parsed.user?.uid || !parsed.user.coupleId) return null;
    return {
      user: parsed.user,
      queries: parsed.queries.filter((q) => now - q.updatedAt < SNAPSHOT_MAX_AGE_MS),
    };
  } catch {
    return null;
  }
}

// ── 저장소 ──
// 저장소를 못 쓰는 환경(사생활 보호 모드 등)에서는 조용히 넘긴다 — 예전처럼 서버를 기다릴 뿐이다.

let store: UseStore | undefined;
const getStore = () => (store ??= createStore('uandi-session', 'snapshot'));

/** 로그아웃이 시작되면 true. 지운 뒤에 예약돼 있던 저장이 되살리지 못하게 한다 */
let savingBlocked = false;

export async function loadSnapshot(): Promise<SessionSnapshot | null> {
  try {
    return parseSnapshot(await get(SNAPSHOT_KEY, getStore()));
  } catch {
    return null;
  }
}

/** 로그아웃·탈퇴 때 이 기기에 남은 스냅샷을 지운다. 다음 로그인까지 저장도 멈춘다 */
export async function clearSnapshot(): Promise<void> {
  savingBlocked = true;
  try {
    await del(SNAPSHOT_KEY, getStore());
  } catch {
    // 저장소를 못 쓰면 저장된 것도 없다
  }
}

/** 되살린 조회는 "다시 받아야 함"으로 표시해, 화면에 보이는 즉시 서버에서 새로 받게 한다 */
export function restoreQueries(queryClient: QueryClient, queries: SnapshotQuery[]): void {
  for (const { key, data, updatedAt } of queries) {
    queryClient.setQueryData(key, data, { updatedAt });
    void queryClient.invalidateQueries({ queryKey: key, exact: true, refetchType: 'none' });
  }
}

function collectQueries(queryClient: QueryClient, uid: string, coupleId: string): SnapshotQuery[] {
  const oldest = Date.now() - SNAPSHOT_MAX_AGE_MS;
  return queryClient
    .getQueryCache()
    .getAll()
    .filter(
      ({ queryKey, state }) =>
        state.status === 'success' &&
        state.dataUpdatedAt > oldest &&
        isSnapshotQuery(queryKey, uid, coupleId)
    )
    .map(({ queryKey, state }) => ({
      key: queryKey,
      data: state.data,
      updatedAt: state.dataUpdatedAt,
    }));
}

const SAVE_DELAY_MS = 1000;

/**
 * 서버에서 확인된 사용자의 스냅샷을 저장하기 시작한다. 조회 결과가 바뀌면 잠시 모았다가 저장하고,
 * 앱이 뒤로 가면(웹뷰는 그대로 종료될 수 있다) 바로 저장한다. 멈추는 함수를 돌려준다.
 */
export function startSavingSnapshot(queryClient: QueryClient, user: User): () => void {
  const { uid, coupleId } = user;
  if (!coupleId) return () => {};
  savingBlocked = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const save = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (savingBlocked) return;
    const queries = collectQueries(queryClient, uid, coupleId);
    set(SNAPSHOT_KEY, serializeSnapshot({ user, queries }), getStore()).catch(() => {});
  };
  const schedule = () => {
    timer ??= setTimeout(save, SAVE_DELAY_MS);
  };
  const saveWhenHidden = () => {
    if (document.visibilityState === 'hidden' && timer) save();
  };

  schedule();
  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    if (isSnapshotQuery(event.query.queryKey, uid, coupleId)) schedule();
  });
  document.addEventListener('visibilitychange', saveWhenHidden);

  return () => {
    unsubscribe();
    document.removeEventListener('visibilitychange', saveWhenHidden);
    if (timer) clearTimeout(timer);
  };
}
