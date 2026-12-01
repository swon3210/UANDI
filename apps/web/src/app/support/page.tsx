import { LegalPage, legalMetadata } from '@/components/legal/LegalPage';

// 본문은 언어별 파일(content/legal/support.{ko,en}.tsx)에 있다
export function generateMetadata() {
  return legalMetadata('support');
}

export default function SupportPage() {
  return <LegalPage name="support" />;
}
