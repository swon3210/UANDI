'use client';

import { useTranslations } from 'next-intl';
import { AI_RATE_LIMITED } from '@/services/ai';

/**
 * AI 요청 오류를 화면 문구로 바꾼다. 일일 한도 초과만 따로 안내하고, 나머지는 화면별 실패 문구(fallback)를 쓴다.
 * 서버가 보낸 오류 문구는 한국어라 그대로 보여 주지 않는다.
 */
export function useAiErrorMessage() {
  const t = useTranslations('common');
  return (error: unknown, fallback: string): string =>
    error instanceof Error && error.message === AI_RATE_LIMITED ? t('aiRateLimited') : fallback;
}
