import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildGaRequests, parseGaReport } from '@/lib/admin/ga-report';

const row = (dimensions: string[], ...metrics: number[]) => ({
  dimensionValues: dimensions.map((value) => ({ value })),
  metricValues: metrics.map((v) => ({ value: String(v) })),
});

describe('buildGaRequests', () => {
  it('기준일로 끝나는 7일과 겹치지 않는 그 전 7일을 묻는다(해가 바뀌어도)', () => {
    const { basic, features } = buildGaRequests('2027-01-03');
    const ranges = [
      { name: 'current', startDate: '2026-12-28', endDate: '2027-01-03' },
      { name: 'previous', startDate: '2026-12-21', endDate: '2026-12-27' },
    ];
    for (const req of [...basic, features]) assert.deepEqual(req.dateRanges, ranges);
  });
});

describe('parseGaReport', () => {
  const active = {
    rows: [row(['current'], 20), row(['previous'], 15)],
    metadata: { timeZone: 'Asia/Seoul' },
  };

  it('두 기간의 값을 짝지어 단계는 정해진 순서로, 기능·화면은 많은 순으로 담는다', () => {
    const report = parseGaReport(
      '2027-01-03',
      [
        active,
        { rows: [row(['couple_joined', 'current'], 2), row(['sign_up', 'previous'], 4)] },
        {
          rows: [
            row(['/inner/cashbook/history', 'current'], 8),
            row(['/inner/cashbook', 'current'], 18),
            row(['/old', 'previous'], 3),
          ],
        },
      ],
      {
        rows: [
          row(['budget', 'current'], 2, 5),
          row(['entry_add', 'current'], 9, 60),
          row(['entry_add', 'previous'], 7, 40),
          row(['(not set)', 'current'], 9, 9),
        ],
      }
    );
    assert.equal(report.from, '2026-12-28');
    assert.equal(report.timeZone, 'Asia/Seoul');
    assert.deepEqual(report.activeUsers, { current: 20, previous: 15 });
    assert.deepEqual(report.steps, [
      { step: 'sign_up', users: { current: 0, previous: 4 } },
      { step: 'couple_created', users: { current: 0, previous: 0 } },
      { step: 'couple_joined', users: { current: 2, previous: 0 } },
    ]);
    assert.deepEqual(report.features, [
      { feature: 'entry_add', users: { current: 9, previous: 7 }, events: 60 },
      { feature: 'budget', users: { current: 2, previous: 0 }, events: 5 },
    ]);
    // 이번 7일에 아무도 안 본 화면은 뺀다
    assert.deepEqual(
      report.pages.map((p) => p.path),
      ['/inner/cashbook', '/inner/cashbook/history']
    );
  });

  it('데이터가 없으면 0으로, 맞춤 정의가 없으면 features 를 null 로 둔다', () => {
    const report = parseGaReport('2027-01-03', [{}, {}, {}], null);
    assert.deepEqual(report.activeUsers, { current: 0, previous: 0 });
    assert.equal(report.features, null);
    assert.deepEqual(report.pages, []);
    assert.deepEqual(parseGaReport('2027-01-03', [{}, {}, {}], {}).features, []);
  });
});
