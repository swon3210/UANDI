import { useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { FeedbackFormSubmit } from '@uandi/ui';
import { trackEvent, sanitizePath } from '@/lib/analytics';
import { getClientPlatform } from '@/lib/native';
import { getPreviousPath } from '@/lib/nav-history';
import { uploadFeedbackScreenshot } from '@/lib/firebase/storage';
import { newFeedbackId, submitFeedback } from '@/services/feedback';
import { compressImage } from '@/utils/image-compress';
import type { FeedbackContext, User } from '@/types';

/** 자동 첨부 정보. 가계부 내용은 담지 않는다. */
function collectContext(): FeedbackContext {
  const previous = getPreviousPath();
  const sha = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
  return {
    platform: getClientPlatform(),
    userAgent: navigator.userAgent.slice(0, 512),
    appVersion: sha ? sha.slice(0, 7) : null,
    previousPath: previous ? sanitizePath(previous.split('?')[0]) : null,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
  };
}

/**
 * 의견 보내기 제출. 실패 후 재시도해도 같은 피드백 id를 쓴다.
 * 이미 올라간 스크린샷은 다시 올리지 않는다 — Storage 규칙상 덮어쓰기가 막혀 있어,
 * 여러 장 중 일부만 올라간 뒤 재시도할 때 같은 경로로 또 올리면 거부된다.
 */
export function useSubmitFeedback(user: User | null) {
  const feedbackIdRef = useRef<string | null>(null);
  const uploadedRef = useRef(new Map<File, Promise<string>>());
  // 경로 번호. 실패해 지운 장의 번호도 다시 쓰지 않는다(일부만 기록됐을 수 있다).
  const seqRef = useRef(0);

  return useMutation({
    mutationFn: async (values: FeedbackFormSubmit) => {
      if (!user) throw new Error('NOT_AUTHENTICATED');
      const feedbackId = (feedbackIdRef.current ??= newFeedbackId());
      const uploaded = uploadedRef.current;
      const screenshotPaths = await Promise.all(
        values.screenshots.map((file) => {
          let pending = uploaded.get(file);
          if (!pending) {
            const seq = seqRef.current++;
            pending = compressImage(file).then((compressed) =>
              uploadFeedbackScreenshot({ uid: user.uid, feedbackId, seq, file: compressed })
            );
            uploaded.set(file, pending);
            // 실패한 장은 다음 시도에서 새 번호로 다시 올린다
            pending.catch(() => uploaded.delete(file));
          }
          return pending;
        })
      );
      await submitFeedback(feedbackId, {
        uid: user.uid,
        coupleId: user.coupleId,
        type: values.type,
        content: values.content,
        contactEmail: values.contactEmail,
        screenshotPaths,
        context: collectContext(),
      });
    },
    onSuccess: (_data, values) => {
      feedbackIdRef.current = null;
      uploadedRef.current = new Map();
      seqRef.current = 0;
      trackEvent('feedback_submit', { type: values.type });
    },
  });
}
