import { LegalPage, legalMetadata } from '@/components/legal/LegalPage';

// 본문은 언어별 파일(content/legal/privacy.{ko,en}.tsx)에 있다
export function generateMetadata() {
  return legalMetadata('privacy');
}

export default function PrivacyPolicyPage() {
  return <LegalPage name="privacy" />;
}
