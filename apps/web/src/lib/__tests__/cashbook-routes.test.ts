import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildAnalysisHref,
  buildDashboardHref,
  buildEntryHref,
  buildHistoryHref,
  buildPlanItemsHref,
  buildPlanWizardHref,
  cashbookDestinationSchema,
  hrefForDestination,
  parseHistoryLinkParams,
} from '@/lib/cashbook-routes';

const queryOf = (href: string) => new URLSearchParams(href.split('?')[1] ?? '');

describe('buildHistoryHref / parseHistoryLinkParams', () => {
  it('파라미터가 없으면 쿼리 없는 경로', () => {
    assert.equal(buildHistoryHref(), '/inner/cashbook/history');
  });

  it('달·타입·카테고리를 만들고 그대로 읽어 온다', () => {
    const params = {
      category: '식비',
      month: { year: 2026, month: 10 },
      type: 'expense' as const,
    };
    const href = buildHistoryHref(params);
    assert.deepEqual(parseHistoryLinkParams(queryOf(href)), params);
  });

  it('카테고리 여럿은 category를 반복해 만들고 그대로 읽어 온다', () => {
    const params = {
      categories: ['월세', '보험'],
      month: { year: 2026, month: 9 },
      type: 'expense' as const,
    };
    const href = buildHistoryHref(params);
    assert.deepEqual(queryOf(href).getAll('category'), ['월세', '보험']);
    assert.deepEqual(parseHistoryLinkParams(queryOf(href)), params);
    // 하나뿐이면 단일 카테고리 링크와 같다
    assert.equal(
      buildHistoryHref({ categories: ['월세'] }),
      buildHistoryHref({ category: '월세' })
    );
  });

  it('범위가 있으면 달 대신 범위를 쓴다', () => {
    const href = buildHistoryHref({
      month: { year: 2026, month: 0 },
      range: { start: '2026-01-01', end: '2026-12-31' },
    });
    assert.deepEqual(parseHistoryLinkParams(queryOf(href)), {
      range: { start: '2026-01-01', end: '2026-12-31' },
    });
  });

  it('형식이 틀린 값은 버린다', () => {
    const query = new URLSearchParams({
      year: '2026',
      month: '12', // 0-based라 11까지
      start: '2026-1-1',
      end: '2026-01-31',
      type: 'transfer',
    });
    assert.deepEqual(parseHistoryLinkParams(query), {});
  });

  it('달력 보기·날짜를 만들고 읽는다 — 날짜가 있으면 view 는 붙이지 않는다', () => {
    assert.deepEqual(parseHistoryLinkParams(queryOf(buildHistoryHref({ view: 'calendar' }))), {
      view: 'calendar',
    });
    const href = buildHistoryHref({ view: 'list', date: '2026-01-05' });
    assert.equal(queryOf(href).get('view'), null);
    assert.deepEqual(parseHistoryLinkParams(queryOf(href)), { date: '2026-01-05' });
  });

  it('틀린 view·형식이 틀린 날짜·미래 달의 날짜는 버린다', () => {
    const next = new Date();
    next.setDate(1);
    next.setMonth(next.getMonth() + 1);
    const future = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
    assert.deepEqual(
      parseHistoryLinkParams(new URLSearchParams({ view: 'grid', date: '2026-13-40' })),
      {}
    );
    assert.deepEqual(parseHistoryLinkParams(new URLSearchParams({ date: future })), {});
  });

  it('내역 편집 링크', () => {
    assert.equal(buildEntryHref('abc'), '/inner/cashbook/history?entryId=abc');
  });
});

describe('buildDashboardHref', () => {
  it('기본값은 생략한다', () => {
    assert.equal(buildDashboardHref(), '/inner/cashbook');
    assert.equal(buildDashboardHref({ period: 'monthly', group: 'all' }), '/inner/cashbook');
  });

  it('세부 필터는 그룹이 지출·수입일 때만 붙는다', () => {
    assert.equal(buildDashboardHref({ subGroup: 'fixed' }), '/inner/cashbook');
    assert.equal(
      buildDashboardHref({ group: 'expense', subGroup: 'fixed', at: '2026-10-01' }),
      '/inner/cashbook?at=2026-10-01&group=expense&sub=fixed'
    );
  });
});

describe('경제 목표·분석 링크', () => {
  it('위저드는 단계 쿼리가 없으면 인트로', () => {
    assert.equal(buildPlanWizardHref(), '/inner/cashbook/plan/annual/wizard?step=intro');
    assert.equal(
      buildPlanWizardHref('?step=income&catIdx=1'),
      '/inner/cashbook/plan/annual/wizard?step=income&catIdx=1'
    );
  });

  it('예산 항목은 그룹이 필수', () => {
    assert.equal(buildPlanItemsHref('income'), '/inner/cashbook/plan/annual/items?group=income');
  });

  it('분석 링크는 달을 1일 날짜로 넘긴다', () => {
    const query = queryOf(
      buildAnalysisHref({
        group: 'expense',
        month: '2026-10',
        categories: ['식비', '교통'],
        compare: 'median',
      })
    );
    assert.equal(query.get('group'), 'expense');
    assert.equal(query.get('at'), '2026-10-01');
    assert.deepEqual(query.getAll('cat'), ['식비', '교통']);
    assert.equal(query.get('cmp'), 'median');
  });
});

describe('cashbookDestinationSchema / hrefForDestination', () => {
  const href = (input: unknown) => hrefForDestination(cashbookDestinationSchema.parse(input));

  it('파라미터 없는 페이지는 경로 그대로', () => {
    assert.equal(href({ page: 'categories' }), '/inner/cashbook/categories');
    assert.equal(href({ page: 'aiSettings' }), '/settings/ai');
  });

  it('내역: 달은 0-based 쿼리로 바뀐다', () => {
    const query = queryOf(href({ page: 'history', month: '2026-11', category: '식비' }));
    assert.equal(query.get('year'), '2026');
    assert.equal(query.get('month'), '10');
    assert.equal(query.get('category'), '식비');
  });

  it('내역: 글자 조건은 검색어로, 작성자 조건은 브라우저가 찾은 uid가 있을 때만 붙는다', () => {
    const destination = cashbookDestinationSchema.parse({
      page: 'history',
      keyword: '택시',
      author: 'partner',
    });
    const withUid = queryOf(hrefForDestination(destination, { creatorUid: 'uid-2' }));
    assert.equal(withUid.get('keyword'), '택시');
    assert.equal(withUid.get('creator'), 'uid-2');
    assert.deepEqual(parseHistoryLinkParams(withUid), { keyword: '택시', creator: 'uid-2' });
    // uid를 모르면 작성자 조건은 빠진다(다른 사람 것까지 보이는 쪽이 틀린 사람 것만 보이는 것보다 낫다)
    assert.equal(queryOf(hrefForDestination(destination)).get('creator'), null);
    // 형식이 틀린 작성자는 버린다
    assert.deepEqual(parseHistoryLinkParams(new URLSearchParams('creator=a/b')), {});
  });

  it('대시보드: 연도만 주면 연간 탭', () => {
    assert.equal(
      href({ page: 'dashboard', year: 2025, group: 'income' }),
      '/inner/cashbook?period=yearly&at=2025-01-01&group=income'
    );
  });

  it('모르는 페이지·임의 경로·틀린 형식은 거절한다', () => {
    const rejects = (input: unknown) =>
      assert.equal(cashbookDestinationSchema.safeParse(input).success, false);
    rejects({ page: 'admin' });
    rejects({ page: 'https://example.com' });
    rejects({ page: 'history', month: '2026-13' });
    rejects({ page: 'history', startDate: '2026-01-01' }); // 종료일 없음
    rejects({ page: 'analysis' }); // 그룹 필수
  });
});
