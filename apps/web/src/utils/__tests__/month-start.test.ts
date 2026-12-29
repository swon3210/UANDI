import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import dayjs from 'dayjs';
import { hrefForDestination, parseHistoryLinkParams } from '../../lib/cashbook-routes.ts';
import { DEFAULT_MONTH_RULE, monthCursorOf, setActiveMonthRule } from '../../lib/month-start.ts';
import { buildCategoryAnalysisHref, parseCategoryAnalysisParams } from '../category-analysis.ts';
import {
  currentCursor,
  getPeriodRange,
  isCurrentPeriod,
  isFuturePeriod,
  resolvePeriod,
} from '../date.ts';

// 한 달 시작일(docs/pages/inner/cashbook-month-start-day.md)을 화면 유틸이 따르는지 본다.
// 기간 계산 자체는 cashbook-core 의 month-period.test.ts 가 검증한다.
const PAYDAY = { day: 25, shiftToBusinessDay: true, useKoreanHolidays: true };
const key = (date: Date) => dayjs(date).format('YYYY-MM-DD');
const freeze = (iso: string) =>
  mock.timers.enable({ apis: ['Date'], now: new Date(`${iso}T12:00:00`) });

afterEach(() => {
  mock.timers.reset();
  setActiveMonthRule(DEFAULT_MONTH_RULE);
});

describe('설정하지 않은 커플', () => {
  it('달력의 달과 같고 날짜 범위를 붙이지 않는다', () => {
    freeze('2026-12-29');
    const month = resolvePeriod({ mode: 'month', year: 2026, month: 11 });
    assert.equal(month.start.getTime(), dayjs('2026-12-01').startOf('month').valueOf());
    assert.equal(month.end.getTime(), dayjs('2026-12-01').endOf('month').valueOf());
    assert.equal(month.rangeLabel, undefined);
    assert.equal(resolvePeriod({ mode: 'last3Months' }).rangeLabel, undefined);
    assert.equal(currentCursor('monthly').format('YYYY-MM-DD'), '2026-12-01');
  });
});

describe('25일 시작 + 쉬는 날 보정, 2026-12-29', () => {
  beforeEach(() => {
    freeze('2026-12-29');
    setActiveMonthRule(PAYDAY);
  });

  it('현재 기간은 2027년 1월이고 연간은 아직 2026년이다', () => {
    const cursor = currentCursor('monthly');
    assert.equal(cursor.format('YYYY-MM-DD'), '2027-01-01');
    assert.equal(isCurrentPeriod('monthly', cursor), true);
    assert.equal(isFuturePeriod('monthly', cursor), false);
    assert.equal(isFuturePeriod('monthly', cursor.add(1, 'month')), true);
    assert.equal(isFuturePeriod('yearly', cursor), true);
    assert.equal(key(getPeriodRange('yearly', dayjs('2026-01-01')).end), '2026-12-31');
  });

  it('최근 3개월은 이어진 세 기간이다', () => {
    const range = resolvePeriod({ mode: 'last3Months' });
    assert.deepEqual([key(range.start), key(range.end)], ['2026-10-23', '2027-01-24']);
    assert.equal(range.rangeLabel, '10.23 ~ 1.24');
  });

  it('날짜 딥링크는 현재 기간 안이면 살리고 다음 기간이면 버린다', () => {
    const parse = (date: string) => parseHistoryLinkParams(new URLSearchParams({ date })).date;
    assert.equal(parse('2027-01-24'), '2027-01-24');
    assert.equal(parse('2027-01-25'), undefined);
    assert.equal(monthCursorOf(new Date(2026, 11, 23)).format('YYYY-MM'), '2026-12');
  });

  it('분석 링크는 현재 기간이면 달을 생략하고, 지난 달은 그대로 되돌아온다', () => {
    const base = { group: 'expense', subGroup: 'all', categories: [], compare: 'median' } as const;
    const roundTrip = (month: string) => {
      const href = buildCategoryAnalysisHref({ ...base, categories: [], cursor: dayjs(month) });
      const query = new URLSearchParams(href.split('?')[1]);
      return {
        at: query.get('at'),
        month: parseCategoryAnalysisParams(query)?.cursor.format('YYYY-MM'),
      };
    };
    assert.deepEqual(roundTrip('2027-01-01'), { at: null, month: '2027-01' });
    assert.deepEqual(roundTrip('2026-12-01'), { at: '2026-12-01', month: '2026-12' });
  });

  it('말랑이의 내역 링크는 말랑이가 답한 1일~말일 범위로 연다', () => {
    const href = hrefForDestination({ page: 'history', month: '2026-11', category: '식비' });
    const query = new URLSearchParams(href.split('?')[1]);
    assert.equal(query.get('start'), '2026-11-01');
    assert.equal(query.get('end'), '2026-11-30');
    assert.equal(query.get('month'), null);
  });
});

describe('10일 시작, 2027-01-05', () => {
  it('아직 2026년 12월이다', () => {
    freeze('2027-01-05');
    setActiveMonthRule({ day: 10, shiftToBusinessDay: false, useKoreanHolidays: true });
    assert.equal(currentCursor('monthly').format('YYYY-MM'), '2026-12');
    assert.equal(isFuturePeriod('monthly', dayjs('2027-01-01')), true);
  });
});
