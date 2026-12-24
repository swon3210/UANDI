import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getDashboardQuery,
  getHistoryStateToRestore,
  rememberDashboardQuery,
  rememberHistoryState,
  requestHistoryRestore,
  type HistoryTabState,
} from '../cashbook-tab-memory.ts';

const state: HistoryTabState = {
  filter: {
    period: { mode: 'month', year: 2026, month: 10 },
    selectedTypes: [],
    selectedCategoryNames: ['식비'],
    selectedCreatorUids: [],
    keyword: '',
    sort: 'latest',
  } as unknown as HistoryTabState['filter'],
  linkView: null,
  selectedDayKey: null,
};

describe('cashbook-tab-memory', () => {
  it('내역 상태는 탭으로 들어올 때만 되살리고, 화면이 열리면 요청이 소진된다', () => {
    rememberHistoryState('u1', state);
    assert.equal(getHistoryStateToRestore('u1'), null);
    requestHistoryRestore();
    assert.equal(getHistoryStateToRestore('u1'), state);
    assert.equal(getHistoryStateToRestore('u1'), state);
    rememberHistoryState('u1', state);
    assert.equal(getHistoryStateToRestore('u1'), null);
  });

  it('다른 계정의 상태는 쓰지 않는다', () => {
    rememberHistoryState('u1', state);
    requestHistoryRestore();
    assert.equal(getHistoryStateToRestore('u2'), null);
    rememberDashboardQuery('u1', 'period=yearly');
    assert.equal(getDashboardQuery('u1'), 'period=yearly');
    assert.equal(getDashboardQuery('u2'), '');
  });
});
