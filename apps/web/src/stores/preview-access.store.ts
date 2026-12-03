import { atom } from 'jotai';

/**
 * 프리뷰 테스터 확인 상태 (docs/pages/08-get-app.md 「프리뷰 테스터 입장」).
 * PreviewAccessGuard 가 쓰고 입장 페이지(/preview-access)가 읽는다.
 */
export type PreviewAccessStatus = 'idle' | 'checking' | 'allowed' | 'error';

export const previewAccessStatusAtom = atom<PreviewAccessStatus>('idle');
