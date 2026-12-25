import { LegalPage, legalMetadata } from '@/components/legal/LegalPage';
import type { LocaleParams } from '@/i18n/locale-params';

type PageProps = { params: LocaleParams };

// 본문은 언어별 파일(content/legal/account-deletion.{ko,en}.tsx)에 있다
export function generateMetadata({ params }: PageProps) {
  return legalMetadata({ name: 'accountDeletion', params });
}

export default function AccountDeletionPage({ params }: PageProps) {
  return <LegalPage name="accountDeletion" params={params} />;
}
