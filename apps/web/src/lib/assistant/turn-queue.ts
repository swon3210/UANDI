/**
 * 대화 턴을 보낸 순서대로 하나씩 처리하는 줄.
 *
 * 말랑이가 답하는 중에도 다음 말을 보낼 수 있다. 다만 뒤의 말은 앞의 답이 끝난 뒤에 처리해야
 * 앞에서 한 일(저장한 내역·제안 카드)을 지난 대화로 알고 답한다. 줄은 훅 밖(모듈)에 있어
 * 대화 페이지를 떠나도 끝까지 처리된다.
 */
const tails = new Map<string, Promise<void>>();

export function enqueueTurn(key: string, run: () => Promise<void>): Promise<void> {
  const previous = tails.get(key) ?? Promise.resolve();
  // 앞 턴이 던져도 줄은 멈추지 않는다
  const next = previous.then(run).catch((error) => {
    console.error('[assistant] turn failed:', error);
  });
  tails.set(key, next);
  void next.then(() => {
    if (tails.get(key) === next) tails.delete(key);
  });
  return next;
}
