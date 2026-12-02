import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import dayjs from 'dayjs';
import type { AdminUserRow } from '@/services/admin';
import { buildAdminCohorts, cohortPercent } from '@/components/admin/admin-cohorts';

/** 코호트 계산이 읽는 필드만 채운 사용자. 시각은 시간대 표기 없이 적어 실행 환경의 로컬 시간으로 읽힌다. */
function user(
  uid: string,
  createdAt: string | null,
  lastActiveAt: string | null,
  extra: Partial<AdminUserRow> = {}
): AdminUserRow {
  return {
    uid,
    email: `${uid}@example.com`,
    displayName: uid,
    photoURL: null,
    createdAt,
    lastActiveAt,
    coupleId: null,
    partnerEmail: null,
    myEntryCount: 0,
    coupleEntryCount: 0,
    lastEntryAt: null,
    platforms: [],
    ...extra,
  };
}

// 2026-11-25 는 수요일 → 그 주는 11.23(월) ~ 11.29(일)
const NOW = dayjs('2026-11-25T12:00:00');

describe('buildAdminCohorts', () => {
  it('가입 주(월요일 시작)별로 묶고 빈 주도 포함해 최신순으로 돌려준다', () => {
    const { rows } = buildAdminCohorts(
      [
        user('a', '2026-11-02T10:00:00', null), // 월요일
        user('b', '2026-11-08T23:00:00', null), // 같은 주 일요일
        user('c', '2026-11-24T09:00:00', '2026-11-24T09:10:00'),
      ],
      'week',
      NOW
    );
    assert.deepEqual(
      rows.map((r) => [r.label, r.signups]),
      [
        ['2026.11.23 ~ 11.29', 1],
        ['2026.11.16 ~ 11.22', 0],
        ['2026.11.09 ~ 11.15', 0],
        ['2026.11.02 ~ 11.08', 2],
      ]
    );
  });

  it('이번 기간에 가입자가 없어도 이번 기간까지 줄을 만든다', () => {
    const { rows } = buildAdminCohorts([user('a', '2026-11-10T10:00:00', null)], 'week', NOW);
    assert.deepEqual(
      rows.map((r) => r.key),
      ['2026-11-23', '2026-11-16', '2026-11-09']
    );
  });

  it('최근 7일 활동·당일 이탈·이후 이탈로 나누고 합이 가입 수와 같다', () => {
    const created = '2026-10-05T10:00:00';
    const { rows, total } = buildAdminCohorts(
      [
        user('active', created, '2026-11-20T08:00:00'),
        user('same-day', created, '2026-10-05T20:00:00'),
        user('no-activity', created, null),
        user('later', created, '2026-10-20T10:00:00'),
        // 가입 23시간 뒤가 마지막 → 당일 이탈, 25시간 뒤 → 이후 이탈
        user('edge-23h', created, '2026-10-06T09:00:00'),
        user('edge-25h', created, '2026-10-06T11:00:00'),
      ],
      'month',
      NOW
    );
    const october = rows.find((r) => r.label === '2026.10');
    assert.ok(october);
    assert.equal(october.active, 1);
    assert.equal(october.sameDayChurn, 3);
    assert.equal(october.laterChurn, 2);
    assert.equal(october.active + october.sameDayChurn + october.laterChurn, october.signups);
    assert.deepEqual(total, {
      signups: 6,
      coupled: 0,
      recorded: 0,
      sameDayChurn: 3,
      laterChurn: 2,
      active: 1,
    });
  });

  it('정확히 7일 전 활동은 최근 7일 활동이 아니다(요약 카드와 같은 기준)', () => {
    const { total } = buildAdminCohorts(
      [
        user('edge', '2026-10-05T10:00:00', '2026-11-18T12:00:00'),
        user('in', '2026-10-05T10:00:00', '2026-11-18T12:00:01'),
      ],
      'week',
      NOW
    );
    assert.equal(total.active, 1);
    assert.equal(total.laterChurn, 1);
  });

  it('커플 연결은 상대가 있는 사람만, 기록은 본인 내역이 있는 사람만 센다', () => {
    const { total } = buildAdminCohorts(
      [
        user('paired', '2026-11-03T10:00:00', null, {
          coupleId: 'c1',
          partnerEmail: 'p@example.com',
          myEntryCount: 3,
        }),
        user('waiting', '2026-11-03T10:00:00', null, { coupleId: 'c2', coupleEntryCount: 5 }),
        user('none', '2026-11-03T10:00:00', null),
      ],
      'week',
      NOW
    );
    assert.equal(total.signups, 3);
    assert.equal(total.coupled, 1);
    assert.equal(total.recorded, 1);
  });

  it('가입한 지 7일이 안 된 사람이 섞일 수 있는 기간에 observing 을 붙인다', () => {
    const users = [user('a', '2026-11-02T10:00:00', null)];
    // 11.16~11.22 주는 11.23 0시에 끝났고 +7일(11.30)이 아직 안 지났다
    assert.deepEqual(
      buildAdminCohorts(users, 'week', NOW).rows.map((r) => [r.key, r.observing]),
      [
        ['2026-11-23', true],
        ['2026-11-16', true],
        ['2026-11-09', false],
        ['2026-11-02', false],
      ]
    );
    // 월별: 12.03 기준 11월은 끝난 지 7일이 안 됐다 / 12.08 0시면 지났다
    const byMonth = (now: string) =>
      buildAdminCohorts(users, 'month', dayjs(now)).rows.map((r) => [r.label, r.observing]);
    assert.deepEqual(byMonth('2026-12-03T12:00:00'), [
      ['2026.12', true],
      ['2026.11', true],
    ]);
    assert.deepEqual(byMonth('2026-12-08T00:00:00'), [
      ['2026.12', true],
      ['2026.11', false],
    ]);
  });

  it('가입일이 없는 계정은 세지 않고, 사용자가 없으면 줄도 없다', () => {
    assert.deepEqual(buildAdminCohorts([], 'week', NOW).rows, []);
    const { rows, total } = buildAdminCohorts([user('a', null, null)], 'week', NOW);
    assert.deepEqual(rows, []);
    assert.equal(total.signups, 0);
  });
});

describe('cohortPercent', () => {
  it('가입 대비 정수 퍼센트, 가입이 0이면 null', () => {
    assert.equal(cohortPercent(2, 3), 67);
    assert.equal(cohortPercent(1, 3), 33);
    assert.equal(cohortPercent(0, 5), 0);
    assert.equal(cohortPercent(0, 0), null);
  });
});
