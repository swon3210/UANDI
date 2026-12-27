// 핵심 지표 계산 단위 테스트 (docs/12-metrics.md). 실행: node --test scripts/core-metrics-lib.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeMetrics, dayKey, manualRecords, mondayOf, seoulDay } from './core-metrics-lib.mjs';

/** 서울 시각의 ms */
const seoul = (y, m, d, h = 12, mi = 0) => Date.UTC(y, m - 1, d, h - 9, mi);
const day = (y, m, d) => seoulDay(seoul(y, m, d));
const rec = (uid, ...days) => days.map((d) => ({ day: d, uid }));

// 2026-12-23 은 수요일. 이번 주 월요일은 12-21, 지난주 월요일은 12-14.
const today = day(2026, 12, 23);
const run = (couples, extra = {}) =>
  computeMetrics({ userUids: [], couples, today, weeks: 2, ...extra });
const couple = (memberUids, records, createdDay = day(2026, 1, 1), lastActiveDays = {}) => ({
  memberUids,
  records,
  createdDay,
  lastActiveDays,
});

test('날짜는 서울 기준으로 바뀌고, 한 주는 월요일에 시작한다', () => {
  assert.equal(dayKey(seoulDay(seoul(2026, 12, 14, 0, 0))), '2026-12-14');
  assert.equal(dayKey(seoulDay(seoul(2026, 12, 13, 23, 59))), '2026-12-13');
  assert.equal(dayKey(mondayOf(day(2026, 12, 14))), '2026-12-14');
  assert.equal(dayKey(mondayOf(day(2026, 12, 20))), '2026-12-14');
  assert.equal(dayKey(mondayOf(day(2026, 12, 13))), '2026-12-07');
});

test('정기 자동 기록과 작성 시각이 없는 내역은 세지 않는다', () => {
  const at = seoul(2026, 12, 15);
  assert.deepEqual(
    manualRecords([
      { createdAtMs: at, createdBy: 'a', autoRecord: false },
      { createdAtMs: at, createdBy: 'a', autoRecord: true },
      { createdAtMs: null, createdBy: 'a', autoRecord: false },
    ]),
    rec('a', day(2026, 12, 15))
  );
});

test('주간 기록 커플: 서로 다른 2일 이상만 세고, 하루에 여러 건은 하루다', () => {
  const [last, current] = run([
    couple(['a', 'b'], rec('a', day(2026, 12, 14), day(2026, 12, 20))), // 월·일 → 센다
    couple(['c', 'd'], rec('c', day(2026, 12, 15), day(2026, 12, 15))), // 하루에 두 건
    couple(['e', 'f'], rec('e', day(2026, 12, 13), day(2026, 12, 14))), // 주가 갈린다
    couple(['g'], rec('g', day(2026, 12, 16), day(2026, 12, 17))), // 혼자
  ]).weekly;
  assert.equal(last.monday, '2026-12-14');
  assert.equal(last.inProgress, false);
  assert.deepEqual(last.linked, { recordedOnce: 3, active: 1, bothRecorded: 0 });
  assert.deepEqual(last.all, { recordedOnce: 4, active: 2, bothRecorded: 0 });
  assert.equal(current.inProgress, true);
  assert.equal(current.all.recordedOnce, 0);
});

test('둘 다 기록(참고값): 주간 기록 커플 중 지금 멤버 둘 다 적은 커플만 센다', () => {
  const [last] = run([
    couple(['a', 'b'], [...rec('a', day(2026, 12, 14)), ...rec('b', day(2026, 12, 16))]),
    couple(['c', 'd'], rec('c', day(2026, 12, 14), day(2026, 12, 16))),
    // 둘 다 적었지만 같은 날 하루뿐 → 주간 기록 커플이 아니다
    couple(['e', 'f'], [...rec('e', day(2026, 12, 14)), ...rec('f', day(2026, 12, 14))]),
    // 탈퇴한 사람(x)의 기록은 둘로 치지 않는다
    couple(['g'], [...rec('g', day(2026, 12, 14)), ...rec('x', day(2026, 12, 16))]),
  ]).weekly;
  assert.deepEqual(last.all, { recordedOnce: 4, active: 3, bothRecorded: 1 });
});

test('함께 보기: 한 사람만 적어도 최근 7일에 둘 다 앱을 열었으면 센다', () => {
  const from = today - 6;
  const twoDays = rec('a', from, today);
  const view = (records, lastActiveDays, members = ['a', 'b']) =>
    couple(members, records, undefined, lastActiveDays);
  const m = run([
    view(twoDays, { a: today, b: from }), // 짝꿍은 보기만 했다 → 센다
    view(twoDays, { a: today, b: from - 1 }), // 짝꿍이 8일 전에 열었다
    view(twoDays, { a: today }), // 짝꿍이 연 기록이 없다
    view([...rec('a', from), ...rec('b', today)], {}), // 연 기록이 없어도 둘 다 적었으면 연 것
    view(rec('a', today), { a: today, b: today }), // 하루만 적어 대상이 아니다
    view(rec('a', from - 1, today), { a: today, b: today }), // 7일 안에는 하루뿐이다
    view(twoDays, { a: today }, ['a']), // 혼자
  ]);
  assert.deepEqual(m.coViewing, { from: '2026-12-17', to: '2026-12-23', count: 2, of: 4 });
});

test('연결: 가입자 중 멤버가 둘인 커플에 속한 사람의 비율', () => {
  const m = run([couple(['a', 'b'], []), couple(['c'], [])], { userUids: ['a', 'b', 'c', 'd'] });
  assert.deepEqual(m.connection, { count: 2, of: 4 });
});

test('활성화: 첫 7일이 지난 가계부만 분모에 넣고, 7일째까지 센다', () => {
  const made = day(2026, 12, 16); // 7일째 = 12-22 → 오늘(12-23) 기준 끝났다
  const m = run([
    couple(['a', 'b'], rec('a', made, made + 6), made),
    couple(['c', 'd'], rec('c', made, made + 7), made), // 8일째 기록은 밖
    couple(['e', 'f'], rec('e', made + 1, made + 2), made + 1), // 아직 7일이 안 지났다
    couple(['g'], [], made),
  ]);
  assert.deepEqual(m.activation, { linked: { count: 1, of: 2 }, all: { count: 1, of: 3 } });
});

test('유지: 첫 기록 4주 뒤 7일 안에 기록했는지 보고, 그 7일이 안 끝났으면 뺀다', () => {
  const first = today - 35; // 28~34일 뒤 구간이 어제 끝났다
  const m = run([
    couple(['a', 'b'], rec('a', first, first + 34)),
    couple(['c', 'd'], rec('c', first, first + 27)), // 구간 하루 전이 마지막
    couple(['e', 'f'], rec('e', first + 1, first + 30)), // 구간이 아직 안 끝났다
    couple(['g', 'h'], []), // 기록이 없으면 대상이 아니다
    couple([], rec('x', first)), // 둘 다 탈퇴 — 전체에만 들어간다
  ]);
  const week4 = m.retention.find((r) => r.week === 4);
  assert.deepEqual(week4.linked, { count: 1, of: 2 });
  assert.deepEqual(week4.all, { count: 1, of: 3 });
});

test('기록 일수 분포는 끝난 지난주를 본다', () => {
  const m = run([
    couple(['a', 'b'], rec('a', day(2026, 12, 14), day(2026, 12, 15), day(2026, 12, 16))),
    couple(['c', 'd'], rec('c', day(2026, 12, 22))),
  ]);
  assert.equal(m.dayDistribution.monday, '2026-12-14');
  assert.deepEqual(m.dayDistribution.linked, [1, 0, 0, 1, 0, 0, 0, 0]);
});
