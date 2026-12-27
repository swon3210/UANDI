/**
 * 핵심 지표 계산의 순수 로직 (docs/12-metrics.md). Firebase 를 import 하지 않는다.
 * 테스트: node --test scripts/core-metrics-lib.test.mjs
 *
 * 날짜는 모두 "서울 날짜 번호"(1970-01-01 = 0 인 정수)로 다룬다. 한 주는 월요일에 시작한다.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 한 주에 이만큼의 서로 다른 날에 기록하면 「주간 기록 커플」이다 */
export const ACTIVE_DAYS = 2;
/** 활성화를 판단하는 기간: 가계부를 만든 날부터 7일 */
export const ACTIVATION_WINDOW_DAYS = 7;
/** 「함께 보기」를 판단하는 기간: 오늘까지 최근 7일 */
export const CO_VIEWING_WINDOW_DAYS = 7;
/** 첫 기록 후 몇 주 뒤를 볼 것인가. 핵심 지표는 4주, 나머지는 기준을 조정할 때 참고한다 */
export const RETENTION_WEEKS = [1, 2, 4, 8];

export const seoulDay = (ms) => Math.floor((ms + SEOUL_OFFSET_MS) / DAY_MS);
export const mondayOf = (day) => Math.floor((day + 3) / 7) * 7 - 3;
export const dayKey = (day) => new Date(day * DAY_MS).toISOString().slice(0, 10);

const isLinked = (couple) => couple.memberUids.length === 2;

/** 두 묶음으로 나눠 센다: 지금 둘이 연결된 커플 / 혼자 쓰거나 탈퇴한 가계부까지 전부 */
function byGroup(couples, compute) {
  return { linked: compute(couples.filter(isLinked)), all: compute(couples) };
}

/**
 * 사람이 기록한 날만 남긴다.
 * @param entries {createdAtMs: number|null, createdBy: string, autoRecord: boolean}[]
 * @returns {day: number, uid: string}[]
 */
export function manualRecords(entries) {
  return entries
    .filter((e) => !e.autoRecord && e.createdAtMs != null)
    .map((e) => ({ day: seoulDay(e.createdAtMs), uid: e.createdBy }));
}

const daysBetween = (couple, from, to) =>
  new Set(couple.records.filter((r) => r.day >= from && r.day <= to).map((r) => r.day)).size;

function weekStats(couples, monday) {
  const sunday = monday + 6;
  const active = couples.filter((c) => daysBetween(c, monday, sunday) >= ACTIVE_DAYS);
  const bothRecorded = active.filter((c) => {
    const authors = new Set(
      c.records.filter((r) => r.day >= monday && r.day <= sunday).map((r) => r.uid)
    );
    return isLinked(c) && c.memberUids.every((uid) => authors.has(uid));
  });
  return {
    recordedOnce: couples.filter((c) => daysBetween(c, monday, sunday) >= 1).length,
    active: active.length,
    bothRecorded: bothRecorded.length,
  };
}

/**
 * 함께 보기: 최근 7일(오늘 포함)에 ACTIVE_DAYS 일 이상 기록한 커플 중, 그 7일에 둘 다 앱을 연 커플.
 * 앱을 연 기록은 마지막 시각만 남아 지난 주의 값은 구할 수 없다. 끝이 오늘인 기간이면 정확히 센다.
 */
function coViewing(couples, today) {
  const from = today - (CO_VIEWING_WINDOW_DAYS - 1);
  const active = couples.filter((c) => isLinked(c) && daysBetween(c, from, today) >= ACTIVE_DAYS);
  // 내역을 적었다면 앱을 연 것이다
  const opened = (c, uid) =>
    (c.lastActiveDays[uid] ?? -Infinity) >= from ||
    c.records.some((r) => r.uid === uid && r.day >= from && r.day <= today);
  return {
    from: dayKey(from),
    to: dayKey(today),
    count: active.filter((c) => c.memberUids.every((uid) => opened(c, uid))).length,
    of: active.length,
  };
}

/** 첫 7일이 다 지난 가계부 중, 그 안에 ACTIVE_DAYS 일 이상 기록한 가계부 */
function activation(couples, today) {
  const done = couples.filter(
    (c) => c.createdDay != null && c.createdDay + ACTIVATION_WINDOW_DAYS <= today
  );
  const hit = done.filter(
    (c) => daysBetween(c, c.createdDay, c.createdDay + ACTIVATION_WINDOW_DAYS - 1) >= ACTIVE_DAYS
  );
  return { count: hit.length, of: done.length };
}

/** 첫 기록일부터 7일씩 끊어, week 주 뒤의 7일이 다 지난 가계부 중 그 7일에 기록한 가계부 */
function retention(couples, today, week) {
  const starts = couples
    .filter((c) => c.records.length > 0)
    .map((c) => ({ c, from: Math.min(...c.records.map((r) => r.day)) + week * 7 }))
    .filter(({ from }) => from + 7 <= today);
  const kept = starts.filter(({ c, from }) => daysBetween(c, from, from + 6) >= 1);
  return { count: kept.length, of: starts.length };
}

/** 최근 끝난 주에 며칠 기록했는지 분포 — ACTIVE_DAYS 기준이 맞는지 볼 때 쓴다 */
function dayDistribution(couples, monday) {
  const counts = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const c of couples) counts[daysBetween(c, monday, monday + 6)] += 1;
  return counts;
}

/**
 * @param userUids 가입한 사람의 uid
 * @param couples {memberUids: string[], createdDay: number|null, records: {day, uid}[],
 *   lastActiveDays: Record<uid, 마지막으로 앱을 연 날>}[]
 * @param today 서울 날짜 번호
 * @param weeks 최근 몇 주를 볼 것인가 (진행 중인 이번 주 포함)
 */
export function computeMetrics({ userUids, couples, today, weeks }) {
  const thisMonday = mondayOf(today);
  const lastMonday = thisMonday - 7;
  const linkedUids = new Set(couples.filter(isLinked).flatMap((c) => c.memberUids));

  return {
    connection: {
      count: userUids.filter((uid) => linkedUids.has(uid)).length,
      of: userUids.length,
    },
    weekly: Array.from({ length: weeks }, (_, i) => {
      const monday = thisMonday - (weeks - 1 - i) * 7;
      return {
        monday: dayKey(monday),
        inProgress: monday === thisMonday,
        ...byGroup(couples, (list) => weekStats(list, monday)),
      };
    }),
    coViewing: coViewing(couples, today),
    activation: byGroup(couples, (list) => activation(list, today)),
    retention: RETENTION_WEEKS.map((week) => ({
      week,
      ...byGroup(couples, (list) => retention(list, today, week)),
    })),
    dayDistribution: {
      monday: dayKey(lastMonday),
      ...byGroup(couples, (list) => dayDistribution(list, lastMonday)),
    },
  };
}
