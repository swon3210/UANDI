import type { ReactElement } from 'react';

/**
 * 공개 안내 문서(개인정보처리방침·고객 지원·계정 삭제) 한 언어판.
 * 문서 본문은 메시지 키로 쪼개지 않고 언어별 파일에 통째로 둔다(docs/10-i18n.md 「공개 안내 문서」).
 */
export type LegalDocument = {
  /** 헤더 제목 */
  title: string;
  /** 메타 description */
  description: string;
  /** <article> 안에 들어갈 본문 */
  Body: () => ReactElement;
};
