import { collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getDb } from '@/lib/firebase/config';
import type { FeedbackContext, FeedbackType } from '@/types';

export type SubmitFeedbackInput = {
  uid: string;
  coupleId: string | null;
  type: FeedbackType;
  content: string;
  contactEmail: string | null;
  /** 이미 올린 스크린샷의 Storage 경로(최대 10장). 없으면 빈 배열. */
  screenshotPaths: string[];
  context: FeedbackContext;
};

/** 새 피드백 id. 스크린샷 경로에 쓰려고 문서보다 먼저 만든다. */
export function newFeedbackId(): string {
  return doc(collection(getDb(), 'feedback')).id;
}

/**
 * 의견 보내기(docs/pages/07-feedback.md). 스크린샷은 caller가 먼저 올리고 경로만 넘긴다.
 * 문서는 생성 규칙만 있어 같은 feedbackId로는 한 번만 저장된다.
 */
export async function submitFeedback(feedbackId: string, input: SubmitFeedbackInput) {
  await setDoc(doc(getDb(), 'feedback', feedbackId), {
    uid: input.uid,
    coupleId: input.coupleId,
    type: input.type,
    content: input.content,
    contactEmail: input.contactEmail,
    screenshotPaths: input.screenshotPaths,
    context: input.context,
    status: 'new',
    createdAt: serverTimestamp(),
    statusUpdatedAt: null,
  });
}

/** 저장된 문서의 스크린샷 경로 목록. 1장만 받던 시절의 `screenshotPath`도 함께 읽는다. */
export function feedbackScreenshotPaths(data: {
  screenshotPaths?: unknown;
  screenshotPath?: unknown;
}): string[] {
  if (Array.isArray(data.screenshotPaths)) {
    return data.screenshotPaths.filter((p): p is string => typeof p === 'string');
  }
  return typeof data.screenshotPath === 'string' ? [data.screenshotPath] : [];
}
