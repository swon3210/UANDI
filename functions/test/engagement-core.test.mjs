// 미입력 리마인더 · 주간 요약 순수 함수 단위 테스트
// (docs/pages/inner/cashbook-engagement-push.md 「단위 테스트」).
// 실행: cd functions && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReminderBody,
  buildSummaryBody,
  isSummaryDay,
  recordedOnAfterEntry,
  reminderLookupDates,
  summarizeWeek,
  summaryWeekRange,
} from '../lib/notifications/engagement-core.js';

const utc = (y, m1, d) => new Date(Date.UTC(y, m1 - 1, d));
/** 서울 시각(y-m-d h:mi)에 해당하는 실제 시각 */
const seoul = (y, m1, d, h = 0, mi = 0) => new Date(Date.UTC(y, m1 - 1, d, h - 9, mi));

test('recordedOnAfterEntry: 처음 기록하면 서울 기준 오늘 날짜를 돌려준다', () => {
  assert.equal(recordedOnAfterEntry(undefined, {}, seoul(2026, 12, 3, 21, 0)), '2026-12-03');
});

test('recordedOnAfterEntry: 이미 오늘이면 쓰지 않는다(null)', () => {
  assert.equal(recordedOnAfterEntry('2026-12-03', {}, seoul(2026, 12, 3, 23, 59)), null);
});

test('recordedOnAfterEntry: 다른 날이면 새 날짜로 바꾼다', () => {
  assert.equal(recordedOnAfterEntry('2026-11-30', {}, seoul(2026, 12, 3, 8, 0)), '2026-12-03');
});

test('recordedOnAfterEntry: 서울 자정 경계 — UTC로는 전날이어도 서울 날짜를 쓴다', () => {
  // 서울 12/4 00:30 = UTC 12/3 15:30
  assert.equal(recordedOnAfterEntry('2026-12-03', {}, seoul(2026, 12, 4, 0, 30)), '2026-12-04');
});

test('recordedOnAfterEntry: 서버 자동 기록은 사람이 쓴 게 아니므로 무시한다', () => {
  const auto = { autoRecord: { categoryId: 'c1', month: '2026-12' } };
  assert.equal(recordedOnAfterEntry('2026-11-30', auto, seoul(2026, 12, 3, 9, 0)), null);
  assert.equal(recordedOnAfterEntry(undefined, auto, seoul(2026, 12, 3, 9, 0)), null);
});

test('reminderLookupDates: 오늘 기준 3일 전·7일 전 기록일을 찾는다', () => {
  assert.deepEqual(reminderLookupDates(utc(2026, 12, 3)), [
    { stage: 3, recordedOn: '2026-11-30' },
    { stage: 7, recordedOn: '2026-11-26' },
  ]);
});

test('isSummaryDay: 일요일에만 true', () => {
  assert.equal(isSummaryDay(utc(2026, 12, 6)), true); // 일
  assert.equal(isSummaryDay(utc(2026, 12, 5)), false); // 토
  assert.equal(isSummaryDay(utc(2026, 12, 7)), false); // 월
});

test('summaryWeekRange: 일요일 기준 그 주 월요일 00:00 ~ 다음 월요일 00:00(서울)', () => {
  const range = summaryWeekRange(utc(2026, 12, 6));
  assert.equal(range.weekKey, '2026-11-30');
  assert.equal(range.start.toISOString(), seoul(2026, 11, 30).toISOString());
  assert.equal(range.end.toISOString(), seoul(2026, 12, 7).toISOString());
});

test('summarizeWeek: 지출만 합산하고 가장 많이 쓴 카테고리를 고른다', () => {
  const summary = summarizeWeek([
    { type: 'expense', amount: 12000, category: '식비' },
    { type: 'expense', amount: 30000, category: '교통' },
    { type: 'expense', amount: 25000, category: '식비' },
    { type: 'income', amount: 3000000, category: '급여' },
  ]);
  assert.deepEqual(summary, { expenseTotal: 67000, expenseCount: 3, topCategory: '식비' });
});

test('summarizeWeek: 수입만 있으면 지출 0건', () => {
  const summary = summarizeWeek([{ type: 'income', amount: 3000000, category: '급여' }]);
  assert.deepEqual(summary, { expenseTotal: 0, expenseCount: 0, topCategory: null });
});

test('summarizeWeek: 금액이 숫자가 아니거나 카테고리가 비어도 죽지 않는다', () => {
  const summary = summarizeWeek([
    { type: 'expense', amount: Number.NaN, category: '식비' },
    { type: 'expense', amount: 5000, category: '' },
  ]);
  assert.deepEqual(summary, { expenseTotal: 5000, expenseCount: 2, topCategory: null });
});

test('summarizeWeek: 저축·투자는 빼고, 저축·투자만 있던 주는 0건이라 보내지 않는다', () => {
  const saving = new Set(['적금']);
  const entries = [
    { type: 'expense', amount: 500000, category: '적금' },
    { type: 'expense', amount: 12000, category: '식비' },
  ];
  assert.deepEqual(summarizeWeek(entries, saving), {
    expenseTotal: 12000,
    expenseCount: 1,
    topCategory: '식비',
  });
  assert.equal(buildSummaryBody(summarizeWeek(entries.slice(0, 1), saving), 'KRW', 'ko'), null);
});

test('buildReminderBody: 단계·언어별 문구', () => {
  assert.equal(
    buildReminderBody(3, 'ko'),
    '가계부를 3일째 쉬고 있어요. 그동안 쓴 것만 가볍게 적어볼까요? ✍️'
  );
  assert.equal(
    buildReminderBody(7, 'ko'),
    '일주일째 기록이 없어요. 큰 지출 몇 개만 적어도 이번 달 흐름이 보여요 🌱'
  );
  assert.equal(
    buildReminderBody(3, 'en'),
    "It's been 3 days since your last entry. Jot down what you spent? ✍️"
  );
  assert.equal(
    buildReminderBody(7, 'en'),
    'No entries for a week. Even a few big ones keep this month in view 🌱'
  );
});

test('buildSummaryBody: 한국어 + 원화', () => {
  assert.equal(
    buildSummaryBody({ expenseTotal: 128400, expenseCount: 12, topCategory: '식비' }, 'KRW', 'ko'),
    '이번 주에 12건, 128,400원 썼어요. 가장 많이 쓴 곳: 식비 📊'
  );
});

test('buildSummaryBody: 영어 + 달러(최소 단위 → $), 1건은 단수', () => {
  assert.equal(
    buildSummaryBody({ expenseTotal: 12840, expenseCount: 12, topCategory: 'Food' }, 'USD', 'en'),
    'This week: $128.40 spent across 12 entries. Top category: Food 📊'
  );
  assert.equal(
    buildSummaryBody({ expenseTotal: 1250, expenseCount: 1, topCategory: 'Food' }, 'USD', 'en'),
    'This week: $12.50 spent across 1 entry. Top category: Food 📊'
  );
});

test('buildSummaryBody: 최다 카테고리가 없으면 그 문장을 뺀다', () => {
  assert.equal(
    buildSummaryBody({ expenseTotal: 5000, expenseCount: 1, topCategory: null }, 'KRW', 'ko'),
    '이번 주에 1건, 5,000원 썼어요 📊'
  );
  assert.equal(
    buildSummaryBody({ expenseTotal: 500, expenseCount: 2, topCategory: null }, 'USD', 'en'),
    'This week: $5.00 spent across 2 entries 📊'
  );
});

test('buildSummaryBody: 지출이 0건이면 보내지 않는다(null)', () => {
  assert.equal(
    buildSummaryBody({ expenseTotal: 0, expenseCount: 0, topCategory: null }, 'KRW', 'ko'),
    null
  );
});
