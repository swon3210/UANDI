/**
 * 대시보드 알림 시트·짝꿍 초대 시트의 overlay id.
 * 짝꿍이 합류하는 순간(CoupleStatusSection) 열려 있는 시트를 닫으려고 모듈에 둔다.
 */
export const noticeOverlay: { sheetId: string | null; inviteId: string | null } = {
  sheetId: null,
  inviteId: null,
};
