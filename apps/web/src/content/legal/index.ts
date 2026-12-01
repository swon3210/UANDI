import type { LegalDocument } from './types';
import { privacyKo } from './privacy.ko';
import { privacyEn } from './privacy.en';
import { supportKo } from './support.ko';
import { supportEn } from './support.en';
import { accountDeletionKo } from './account-deletion.ko';
import { accountDeletionEn } from './account-deletion.en';

export type { LegalDocument } from './types';

const DOCUMENTS = {
  privacy: { ko: privacyKo, en: privacyEn },
  support: { ko: supportKo, en: supportEn },
  accountDeletion: { ko: accountDeletionKo, en: accountDeletionEn },
} satisfies Record<string, { ko: LegalDocument; en: LegalDocument }>;

export type LegalDocumentName = keyof typeof DOCUMENTS;

/** 표시 언어판 문서. 영어가 아니면 한국어 원문을 쓴다 */
export function getLegalDocument(name: LegalDocumentName, locale: string): LegalDocument {
  return locale === 'en' ? DOCUMENTS[name].en : DOCUMENTS[name].ko;
}
