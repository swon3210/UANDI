// 핵심 지표 계산 단위 테스트(docs/12-metrics.md)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeCoreMetrics,
  dayKey,
  seoulDay,
  splitEntries,
  type MetricBook,
} from '@/lib/admin/core-metrics';

/** 서울 시각의 ms */
const seoul = (y: number, m: number, d: number, h = 12, mi = 0) => Date.UTC(y, m - 1, d, h - 9, mi);
const day = (y: number, m: number, d: number) => seoulDay(seoul(y, m, d));
const rec = (uid: string, ...days: number[]) => days.map((d) => ({ day: d, uid }));

const today = day(2026, 12, 23);
const run = (books: MetricBook[], userUids: string[] = []) =>
  computeCoreMetrics({ userUids, books, today });
const book = (
  memberUids: string[],
  records: MetricBook['records'],
  extra: Partial<MetricBook> = {}
): MetricBook => ({
  memberUids,
  records,
  createdDay: day(2026, 1, 1),
  autoDays: [],
  lastActiveDays: {},
  ...extra,
});

test('날짜는 서울 자정에 바뀐다', () => {
  assert.equal(dayKey(seoulDay(seoul(2026, 12, 14, 0, 0))), '2026-12-14');
  assert.equal(dayKey(seoulDay(seoul(2026, 12, 13, 23, 59))), '2026-12-13');
});

test('내역을 직접 적은 것과 자동 기록으로 나누고, 작성 시각이 없으면 뺀다', () => {
  const at = seoul(2026, 12, 15);
  assert.deepEqual(
    splitEntries([
      { createdAtMs: at, createdBy: 'a', autoRecord: false },
      { createdAtMs: at, createdBy: 'a', autoRecord: true },
      { createdAtMs: null, createdBy: 'a', autoRecord: false },
      { createdAtMs: null, createdBy: 'a', autoRecord: true },
    ]),
    { records: rec('a', day(2026, 12, 15)), autoDays: [day(2026, 12, 15)] }
  );
});

test('살아 있는 가계부: 하루에 몰아 적어도, 한 사람만 적어도, 혼자 써도 센다', () => {
  const from = today - 6;
  const m = run([
    book(['a', 'b'], rec('a', from, from, from)), // 한 사람이 하루에 몰아 적었다
    book(['c'], rec('c', today)), // 혼자
    book(['d', 'e'], rec('d', from - 1)), // 8일 전
    book(['f'], [], { lastActiveDays: { f: today } }), // 열기만 하고 새 내역이 없다
  ]);
  assert.deepEqual(m.alive, { from: '2026-12-17', to: '2026-12-23', all: 2, couple: 1, solo: 1 });
});

test('살아 있는 가계부: 자동 기록만 쌓였으면 최근 7일에 누군가 앱을 열었을 때만 센다', () => {
  const from = today - 6;
  const auto = (autoDay: number, lastActiveDays: Record<string, number>) =>
    book(['a', 'b'], [], { autoDays: [autoDay], lastActiveDays });
  assert.equal(run([auto(from, { b: from })]).alive.all, 1);
  assert.equal(run([auto(from, { a: from - 1, b: from - 1 })]).alive.all, 0);
  assert.equal(run([auto(from, {})]).alive.all, 0);
  assert.equal(run([auto(from - 1, { a: today })]).alive.all, 0);
});

test('함께 보기: 살아 있는 커플 가계부 중 최근 7일에 둘 다 앱을 연 비율', () => {
  const from = today - 6;
  const m = run([
    book(['a', 'b'], rec('a', from), { lastActiveDays: { b: from } }), // 짝꿍은 보기만 → 센다
    book(['a', 'b'], rec('a', from), { lastActiveDays: { b: from - 1 } }), // 짝꿍이 8일 전에 열었다
    book(['a', 'b'], rec('a', from)), // 짝꿍이 연 기록이 없다
    book(['a', 'b'], [...rec('a', from), ...rec('b', today)]), // 둘 다 적었으면 연 것
    book(['a', 'b'], [], { lastActiveDays: { a: today, b: today } }), // 새 내역이 없다
    book(['a'], rec('a', from), { lastActiveDays: { a: today } }), // 혼자
  ]);
  assert.deepEqual(m.coViewing, { count: 2, of: 4 });
});

test('연결: 가입자 중 멤버가 둘인 커플에 속한 사람의 비율', () => {
  const m = run([book(['a', 'b'], []), book(['c'], [])], ['a', 'b', 'c', 'd']);
  assert.deepEqual(m.connection, { count: 2, of: 4 });
});

test('활성화: 첫 7일이 지난 가계부 중 그 안에 한 번이라도 적은 비율', () => {
  const made = day(2026, 12, 16); // 7일째 = 12-22 → 오늘(12-23) 기준 끝났다
  const m = run([
    book(['a', 'b'], rec('a', made + 6), { createdDay: made }), // 7일째
    book(['c', 'd'], rec('c', made + 7), { createdDay: made }), // 8일째는 밖
    book(['e', 'f'], rec('e', made + 1), { createdDay: made + 1 }), // 아직 7일이 안 지났다
    book(['g'], [], { createdDay: made }),
  ]);
  assert.deepEqual(m.activation, {
    all: { count: 1, of: 3 },
    couple: { count: 1, of: 2 },
    solo: { count: 0, of: 1 },
  });
});

test('유지: 첫 기록 4주 뒤 7일 안에 적었는지 보고, 그 7일이 안 끝났으면 뺀다', () => {
  const first = today - 35; // 28~34일 뒤 구간이 어제 끝났다
  const m = run([
    book(['a', 'b'], rec('a', first, first + 34)),
    book(['c', 'd'], rec('c', first, first + 27)), // 구간 하루 전이 마지막
    book(['e', 'f'], rec('e', first + 1, first + 30)), // 구간이 아직 안 끝났다
    book(['g', 'h'], []), // 기록이 없으면 대상이 아니다
    book([], rec('x', first)), // 모두 탈퇴 — 전체에만 들어간다
  ]);
  assert.deepEqual(m.retention.couple, { count: 1, of: 2 });
  assert.deepEqual(m.retention.all, { count: 1, of: 3 });
});

test('기록 주기: 최근 28일을 7일씩 나눠 몇 주에 적었는지 센다', () => {
  const old = today - 60;
  const m = run([
    book(['a', 'b'], rec('a', old, today - 27, today - 14, today - 7, today)), // 네 구간 모두
    book(['c', 'd'], rec('c', old, today - 10, today - 10)), // 한 번 몰아 적었다
    book(['e'], rec('e', old)), // 멈췄다
    book(['f'], rec('f', today - 27, today)), // 시작한 지 4주가 안 됐다
  ]);
  assert.deepEqual(m.rhythm, {
    all: [1, 1, 0, 0, 1],
    couple: [0, 1, 0, 0, 1],
    solo: [1, 0, 0, 0, 0],
  });
});
