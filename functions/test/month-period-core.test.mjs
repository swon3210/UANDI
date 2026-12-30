// 한 달 시작일 기간 계산 단위 테스트 (docs/pages/inner/cashbook-month-start-day.md).
// 실행: cd functions && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { monthRuleOf, seoulMonthPeriodOf } from '../lib/notifications/month-period-core.js';
import { KR_HOLIDAYS } from '../lib/notifications/kr-holidays.js';

const CORE = new URL('../../packages/cashbook-core/src/', import.meta.url);
const cases = JSON.parse(
  readFileSync(new URL('utils/__tests__/month-period.cases.json', CORE), 'utf8')
);
/** 한국 시간 그 날 00:00 의 실제 시각 */
const seoul = (key) => new Date(`${key}T00:00:00+09:00`);
const nextDay = (key) => new Date(seoul(key).getTime() + 86_400_000);

for (const c of cases) {
  test(`웹과 같은 기대값: ${c.name}`, () => {
    const rule = {
      day: c.day,
      shiftToBusinessDay: c.shift,
      useKoreanHolidays: c.holidays,
    };
    const expected = {
      year: c.year,
      month: c.month,
      start: seoul(c.start),
      end: nextDay(c.end),
    };
    assert.deepEqual(seoulMonthPeriodOf(seoul(c.date), rule), expected);
    // 한국 시간 23:59 — 서버(UTC) 날짜와 어긋나지 않는 쪽도 확인
    assert.deepEqual(seoulMonthPeriodOf(new Date(`${c.date}T23:59:59+09:00`), rule), expected);
  });
}

// 앱은 내역 날짜를 한국 시간 자정으로 저장한다. 서버 시간대(UTC)로 달을 읽으면 1일 지출이 전달로 간다.
test('설정이 없는 커플의 한국 시간 1일 00:00 지출은 그 달로 계산한다', () => {
  const period = seoulMonthPeriodOf(seoul('2027-01-01'), monthRuleOf({}));
  assert.equal(period.year, 2027);
  assert.equal(period.month, 1);
  assert.equal(period.start.toISOString(), '2026-12-31T15:00:00.000Z');
  assert.equal(period.end.toISOString(), '2027-01-31T15:00:00.000Z');
});

test('monthRuleOf — 형식이 틀리면 1일·보정 없음, 공휴일은 KRW에서만', () => {
  const fallback = { day: 1, shiftToBusinessDay: false, useKoreanHolidays: true };
  for (const monthStart of [undefined, null, 25, { day: 29 }, { day: '25' }]) {
    assert.deepEqual(monthRuleOf({ monthStart }), fallback);
  }
  assert.deepEqual(
    monthRuleOf({ monthStart: { day: 25, shiftToBusinessDay: true }, currency: 'USD' }),
    { day: 25, shiftToBusinessDay: true, useKoreanHolidays: false }
  );
});

test('공휴일 표가 cashbook-core와 같다', () => {
  const source = readFileSync(new URL('constants/kr-holidays.ts', CORE), 'utf8');
  assert.deepEqual([...KR_HOLIDAYS], source.match(/(?<=')\d{4}-\d{2}-\d{2}(?=')/g));
});
