'use client';

import { overlay } from 'overlay-kit';
import { Sheet } from '@uandi/ui';
import { AnalyticsConsentSheet } from './AnalyticsConsentSheet';

type OpenAnalyticsConsentSheetOptions = {
  /** 답했을 때. 답하지 않고 닫으면 false 로 부른다 */
  onAnswer: (granted: boolean) => void;
  /** 방침 보기 — 시트를 닫은 뒤 호출. 답으로 치지 않는다(다음 방문에 다시 묻는다) */
  onViewPolicy: () => void;
};

/** 이용 기록 보내기 동의 시트를 연다(docs/09-analytics.md 「동의」). */
export function openAnalyticsConsentSheet({
  onAnswer,
  onViewPolicy,
}: OpenAnalyticsConsentSheetOptions) {
  overlay.open(({ isOpen, close, unmount }) => {
    const dismiss = () => {
      close();
      setTimeout(unmount, 300);
    };
    const answer = (granted: boolean) => {
      dismiss();
      onAnswer(granted);
    };
    return (
      <Sheet open={isOpen} onOpenChange={(open) => !open && answer(false)}>
        <AnalyticsConsentSheet
          onAccept={() => answer(true)}
          onDecline={() => answer(false)}
          onViewPolicy={() => {
            dismiss();
            onViewPolicy();
          }}
        />
      </Sheet>
    );
  });
}
