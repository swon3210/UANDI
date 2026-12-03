import { notFound } from 'next/navigation';
import { sanitizeNextPath } from '@/lib/app-gate';
import { PREVIEW_ACCESS_PATH, isPreviewAccessEnabled } from '@/lib/preview-access';
import { PreviewAccessClient } from './PreviewAccessClient';

type PreviewAccessPageProps = {
  searchParams: Promise<{ next?: string | string[]; denied?: string | string[] }>;
};

/**
 * 프리뷰 테스터 입장 (docs/pages/08-get-app.md 「프리뷰 테스터 입장」).
 * 프리뷰 배포에서 등록한 계정만 브라우저로 로그인하는 입구. 꺼져 있으면(프로덕션 포함) 없는 페이지다.
 */
export default async function PreviewAccessPage({ searchParams }: PreviewAccessPageProps) {
  if (!isPreviewAccessEnabled()) notFound();

  const { next, denied } = await searchParams;
  const nextPath = sanitizeNextPath(typeof next === 'string' ? next : null);

  return (
    <PreviewAccessClient
      // 이 페이지로 되돌아오면 끝나지 않으므로 홈으로 보낸다
      nextPath={nextPath.startsWith(PREVIEW_ACCESS_PATH) ? '/' : nextPath}
      denied={denied === '1'}
    />
  );
}
