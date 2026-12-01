import { LegalPage, legalMetadata } from '@/components/legal/LegalPage';

// 본문은 언어별 파일(content/legal/account-deletion.{ko,en}.tsx)에 있다
export function generateMetadata() {
  return legalMetadata('accountDeletion');
}

export default function AccountDeletionPage() {
  return <LegalPage name="accountDeletion" />;
}
