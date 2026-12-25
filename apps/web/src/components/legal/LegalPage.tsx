import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft } from 'lucide-react';
import { Header, Button } from '@uandi/ui';
import { getLegalDocument, type LegalDocumentName } from '@/content/legal';
import { getLocaleFromParams, type LocaleParams } from '@/i18n/locale-params';

type LegalPageProps = {
  name: LegalDocumentName;
  params: LocaleParams;
};

/** 공개 안내 문서의 메타데이터 — 표시 언어판의 제목·설명을 쓴다 */
export async function legalMetadata({ name, params }: LegalPageProps): Promise<Metadata> {
  const locale = await getLocaleFromParams(params);
  const t = await getTranslations('common');
  const doc = getLegalDocument(name, locale);
  return {
    title: `${doc.title} | ${t('appName')}`,
    description: doc.description,
    robots: { index: true, follow: true },
  };
}

/** 공개 안내 문서 화면(로그인 없이 열람) — 헤더 + 언어별 본문 */
export async function LegalPage({ name, params }: LegalPageProps) {
  const locale = await getLocaleFromParams(params);
  const t = await getTranslations('common');
  const { title, Body } = getLegalDocument(name, locale);

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        title={title}
        leftSlot={
          <Button variant="ghost" size="icon" asChild aria-label={t('goHome')}>
            <Link href="/">
              <ArrowLeft size={20} />
            </Link>
          </Button>
        }
      />
      <main className="max-w-2xl mx-auto w-full px-4 py-6">
        <article className="prose prose-sm max-w-none text-foreground">
          <Body />
        </article>
      </main>
    </div>
  );
}
