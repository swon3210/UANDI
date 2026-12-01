'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { FeedbackForm, FeedbackResponseNotice, Header, type FeedbackFormSubmit } from '@uandi/ui';
import { BackButton, goBackOrReplace } from '@/components/shell/BackButton';
import { useAuth } from '@/hooks/useAuth';
import { useSubmitFeedback } from '@/hooks/useSubmitFeedback';

const PARENT = '/settings';

/** 의견 보내기 — 피드백·버그 제보(docs/pages/07-feedback.md). */
export default function FeedbackPage() {
  const t = useTranslations('settings.feedbackPage');
  const router = useRouter();
  const { user } = useAuth();
  const submit = useSubmitFeedback(user ?? null);

  if (!user) return null;

  const handleSubmit = async (values: FeedbackFormSubmit) => {
    try {
      await submit.mutateAsync(values);
    } catch (e) {
      console.error('[feedback] 제출 실패:', e);
      toast.error(t('failed'));
      return;
    }
    toast.success(t('sent'), { description: t('sentDescription') });
    goBackOrReplace(router, PARENT);
  };

  return (
    <div className="flex min-h-screen flex-col" data-testid="feedback-page">
      <Header title={t('title')} leftSlot={<BackButton fallbackHref={PARENT} />} />
      <main className="mx-auto w-full max-w-md px-4 pb-10 pt-6">
        <p className="mb-6 text-sm text-muted-foreground">{t('intro')}</p>
        <FeedbackForm
          defaultEmail={user.email}
          onSubmit={handleSubmit}
          isPending={submit.isPending}
        />
        <FeedbackResponseNotice className="mt-8" />
      </main>
    </div>
  );
}
