import type { CashbookFilterState } from '@/hooks/useCashbook';
import type { HistoryView } from '@/components/cashbook/HistoryViewToggle';

/**
 * 하단 탭을 오가도 보던 기간·필터가 남도록 탭별 마지막 상태를 기억한다.
 * 모듈 상태라 새로고침하면 비워진다. 계정이 바뀌면 쓰지 않도록 uid를 함께 둔다.
 * 명세: docs/pages/inner/cashbook-bottom-nav.md 「보던 상태 유지」
 */
export type HistoryTabState = {
  filter: CashbookFilterState;
  linkView: HistoryView | null;
  selectedDayKey: string | null;
};

let dashboard: { uid: string; query: string } | null = null;
let history: { uid: string; state: HistoryTabState } | null = null;
let restoreHistory = false;

export function rememberDashboardQuery(uid: string, query: string) {
  dashboard = { uid, query };
}

export function getDashboardQuery(uid: string) {
  return dashboard?.uid === uid ? dashboard.query : '';
}

export function rememberHistoryState(uid: string, state: HistoryTabState) {
  history = { uid, state };
  restoreHistory = false;
}

/**
 * 하단 탭으로 내역에 들어가기 직전에 호출한다. 탭이 아닌 링크("내역 보기" 등)는 방금 적은 내역을
 * 보여 줘야 해서 옛 필터를 되살리지 않는다.
 */
export function requestHistoryRestore() {
  restoreHistory = true;
}

/** 한 달 시작일이 바뀌면 저장해 둔 기간의 뜻이 달라진다 */
export function forgetHistoryState() {
  history = null;
}

/** 탭으로 들어왔으면 마지막 내역 상태. 렌더 중에 여러 번 불러도 결과가 같다. */
export function getHistoryStateToRestore(uid: string) {
  return restoreHistory && history?.uid === uid ? history.state : null;
}
