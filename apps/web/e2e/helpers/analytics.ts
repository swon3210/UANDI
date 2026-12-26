import { expect, type Page } from '@playwright/test';

export type RecordedEvent = { name: string; params?: Record<string, unknown> };

/** 에뮬레이터 모드에서 앱이 GA 대신 쌓아 둔 이벤트(docs/09-analytics.md 「테스트」). 새로고침하면 비워진다. */
export async function recordedEvents(page: Page): Promise<RecordedEvent[]> {
  return page.evaluate(
    () => (window as unknown as { __analyticsEvents?: RecordedEvent[] }).__analyticsEvents ?? []
  );
}

/** 지금까지의 `feature_used` 를 보낸 순서대로 'feature:via' 로 돌려준다. 그 밖의 파라미터가 섞이면 드러난다. */
export async function usedFeatures(page: Page): Promise<string[]> {
  return (await recordedEvents(page))
    .filter((e) => e.name === 'feature_used')
    .map((e) => {
      const { feature, via, ...rest } = e.params ?? {};
      const extra = Object.keys(rest);
      return `${feature}:${via}${extra.length > 0 ? `+${extra.join(',')}` : ''}`;
    });
}

/** 기능 사용이 이 순서로, 더도 덜도 없이 기록됐는지 확인한다. */
export async function expectUsedFeatures(page: Page, expected: string[]) {
  await expect.poll(() => usedFeatures(page)).toEqual(expected);
}
