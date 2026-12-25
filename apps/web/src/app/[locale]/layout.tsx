import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations } from 'next-intl/server';
import { LocaleSync } from '@/components/LocaleSync';
import { getLocaleFromParams, type LocaleParams } from '@/i18n/locale-params';
import { LOCALES } from '@/lib/locale';
import { isPreviewAccessEnabled } from '@/lib/preview-access';
import { Providers } from '../providers';
import '../globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#E8837A',
};

/** 언어별(ko/en)로 화면을 빌드 때 미리 만든다. 주소에는 언어가 없고 middleware 가 골라 준다. */
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

type RootLayoutProps = {
  children: React.ReactNode;
  params: LocaleParams;
};

export async function generateMetadata({ params }: RootLayoutProps): Promise<Metadata> {
  await getLocaleFromParams(params);
  const t = await getTranslations('metadata');
  return {
    title: t('title'),
    description: t('description'),
    applicationName: t('title'),
    appleWebApp: {
      capable: true,
      title: t('title'),
      statusBarStyle: 'default',
    },
    formatDetection: {
      telephone: false,
    },
    icons: {
      icon: [
        { url: '/icons/favicon.svg', type: 'image/svg+xml' },
        { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
        { url: '/icons/favicon-16.png', sizes: '16x16', type: 'image/png' },
      ],
      apple: [{ url: '/icons/apple-touch-icon-180.png', sizes: '180x180' }],
    },
  };
}

export default async function RootLayout({ children, params }: RootLayoutProps) {
  // 여기서 cookies()·headers() 를 읽으면 모든 화면이 정적 생성에서 빠져 탭 전환이 느려진다.
  const locale = await getLocaleFromParams(params);
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body className="bg-background text-foreground antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <LocaleSync locale={locale} />
          <Providers previewAccess={isPreviewAccessEnabled()}>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
