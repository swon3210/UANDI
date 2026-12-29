import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  disableRecurrence,
  hasRecurrenceChange,
  isSameRecurrence,
  planRecurrence,
  recurrencePlacement,
} from '@/lib/assistant/recurrence-plan';
import type { RecurrenceChanges } from '@/lib/assistant/protocol';
import type { RecurringSchedule } from '@/types';

const NONE: RecurrenceChanges = {
  dayOfMonth: null,
  week: null,
  weekday: null,
  intervalMonths: null,
  anchorMonth: null,
  expectedAmount: null,
  leadDays: null,
  autoRecord: null,
  payer: null,
};
const changes = (over: Partial<RecurrenceChanges>): RecurrenceChanges => ({ ...NONE, ...over });
const CTX = { thisMonth: '2026-12', uid: 'me', partnerUid: 'partner' };

const plan = (current: RecurringSchedule | null, over: Partial<RecurrenceChanges>) => {
  const result = planRecurrence(current, changes(over), CTX);
  if (!result.ok) throw new Error(result.error);
  return result.schedule;
};

describe('planRecurrence', () => {
  it('새로 정할 때 말하지 않은 값은 기본값(매월·당일·자동 기록 꺼짐)', () => {
    assert.deepEqual(plan(null, { dayOfMonth: 25, expectedAmount: 800000 }), {
      enabled: true,
      kind: 'dayOfMonth',
      dayOfMonth: 25,
      expectedAmount: 800000,
    });
  });

  it('몇째 주 무슨 요일로 정할 수 있다', () => {
    assert.deepEqual(plan(null, { week: -1, weekday: 5 }), {
      enabled: true,
      kind: 'nthWeekday',
      week: -1,
      weekday: 5,
      expectedAmount: null,
    });
  });

  it('발생일을 모르면 dayRequired', () => {
    assert.deepEqual(planRecurrence(null, changes({ expectedAmount: 17000 }), CTX), {
      ok: false,
      error: 'dayRequired',
    });
    // 요일만 있고 주가 없어도 날짜를 정할 수 없다
    assert.deepEqual(planRecurrence(null, changes({ weekday: 3 }), CTX), {
      ok: false,
      error: 'dayRequired',
    });
  });

  it('격월 이상인데 기준 달을 말하지 않으면 이번 달', () => {
    const schedule = plan(null, { dayOfMonth: 10, intervalMonths: 2 });
    assert.equal(schedule.intervalMonths, 2);
    assert.equal(schedule.anchorMonth, '2026-12');
  });

  it('지금 값 위에 말한 값만 얹는다', () => {
    const current: RecurringSchedule = {
      enabled: true,
      kind: 'dayOfMonth',
      dayOfMonth: 25,
      expectedAmount: 800000,
      leadDays: 3,
    };
    assert.deepEqual(plan(current, { dayOfMonth: 27 }), { ...current, dayOfMonth: 27 });
  });

  it('매달 며칠에서 몇째 주 요일로 바꾸면 날짜는 지운다', () => {
    const current: RecurringSchedule = { enabled: true, kind: 'dayOfMonth', dayOfMonth: 25 };
    const schedule = plan(current, { week: 2, weekday: 3 });
    assert.equal(schedule.kind, 'nthWeekday');
    assert.equal(schedule.dayOfMonth, undefined);
  });

  it('꺼 둔 정기 발생을 다시 정하면 켠다', () => {
    const current: RecurringSchedule = { enabled: false, kind: 'dayOfMonth', dayOfMonth: 5 };
    assert.equal(plan(current, { expectedAmount: 50000 }).enabled, true);
  });

  it('자동 기록은 예상 금액이 있어야 켤 수 있다', () => {
    assert.deepEqual(planRecurrence(null, changes({ dayOfMonth: 1, autoRecord: true }), CTX), {
      ok: false,
      error: 'autoRecordNeedsAmount',
    });
  });

  it('자동 기록의 작성자: 말하지 않으면 말한 사람, 짝꿍이라고 하면 짝꿍', () => {
    const base = { dayOfMonth: 1, expectedAmount: 10000, autoRecord: true };
    assert.equal(plan(null, base).payerUid, 'me');
    assert.equal(plan(null, { ...base, payer: 'partner' }).payerUid, 'partner');
    assert.deepEqual(
      planRecurrence(null, changes({ ...base, payer: 'partner' }), { ...CTX, partnerUid: null }),
      { ok: false, error: 'noPartner' }
    );
  });

  it('자동 기록을 끄면 작성자도 저장하지 않는다', () => {
    const current: RecurringSchedule = {
      enabled: true,
      kind: 'dayOfMonth',
      dayOfMonth: 1,
      expectedAmount: 10000,
      autoRecord: true,
      payerUid: 'partner',
    };
    const schedule = plan(current, { autoRecord: false });
    assert.equal(schedule.autoRecord, undefined);
    assert.equal(schedule.payerUid, undefined);
  });
});

describe('recurrencePlacement', () => {
  const fixed = { id: 'a', group: 'expense', subGroup: 'fixed_expense', parentCategoryId: null };
  const variable = {
    id: 'b',
    group: 'expense',
    subGroup: 'variable_common',
    parentCategoryId: null,
  };

  it('고정 지출은 그대로', () => {
    assert.deepEqual(recurrencePlacement([], fixed as never), { ok: true, moveTo: null });
  });
  it('하위가 없는 변동 지출 상위는 고정 지출로 옮긴다', () => {
    assert.deepEqual(recurrencePlacement([], variable as never), {
      ok: true,
      moveTo: 'fixed_expense',
    });
  });
  it('비정기 수입은 정기 수입으로 옮긴다', () => {
    const income = { ...variable, group: 'income', subGroup: 'irregular_income' };
    assert.deepEqual(recurrencePlacement([], income as never), {
      ok: true,
      moveTo: 'regular_income',
    });
  });
  it('하위가 있거나 하위 카테고리면 옮기지 않는다', () => {
    assert.deepEqual(recurrencePlacement([{ id: 'c', parentCategoryId: 'b' }], variable as never), {
      ok: false,
    });
    assert.deepEqual(recurrencePlacement([], { ...variable, parentCategoryId: 'p' } as never), {
      ok: false,
    });
  });
});

describe('isSameRecurrence · disableRecurrence', () => {
  it('없는 값과 기본값은 같게 본다', () => {
    assert.ok(
      isSameRecurrence(
        { enabled: true, kind: 'dayOfMonth', dayOfMonth: 5 },
        { enabled: true, kind: 'dayOfMonth', dayOfMonth: 5, leadDays: 0, expectedAmount: null }
      )
    );
    assert.ok(
      !isSameRecurrence(
        { enabled: true, kind: 'dayOfMonth', dayOfMonth: 5 },
        { enabled: true, kind: 'dayOfMonth', dayOfMonth: 6 }
      )
    );
  });
  it('끄면 발생일은 두고 enabled만 끈다', () => {
    const current: RecurringSchedule = { enabled: true, kind: 'dayOfMonth', dayOfMonth: 5 };
    assert.deepEqual(disableRecurrence(current), { ...current, enabled: false });
  });
});

describe('hasRecurrenceChange', () => {
  const on: RecurringSchedule = { enabled: true, kind: 'dayOfMonth', dayOfMonth: 5 };
  const off: RecurringSchedule = { ...on, enabled: false };

  it('켜거나 끄거나 내용이 달라지면 바뀐 것이다', () => {
    assert.ok(hasRecurrenceChange(null, on));
    assert.ok(hasRecurrenceChange(on, off));
    assert.ok(hasRecurrenceChange(on, null));
    assert.ok(hasRecurrenceChange(on, { ...on, dayOfMonth: 6 }));
  });
  it('그대로 저장했거나 전후 모두 꺼져 있으면 바뀐 것이 아니다', () => {
    assert.ok(!hasRecurrenceChange(on, { ...on, leadDays: 0 }));
    assert.ok(!hasRecurrenceChange(undefined, null));
    assert.ok(!hasRecurrenceChange(null, off));
  });
});
