'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/shell/PageHeader';

export default function CashbookLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('dashboard');
  return (
    <>
      <PageHeader title={t('historyTitle')} data-testid="cashbook-header" />
      {children}
    </>
  );
}
