/** 응답 스트림에 살아 있다는 신호를 보내는 간격 */
export const STREAM_HEARTBEAT_MS = 10_000;

/**
 * 응답 스트림이 조용해지지 않게 일정 간격으로 신호(`send`)를 보낸다. 돌려주는 함수를 부르면 멈춘다.
 *
 * 사진·PDF를 읽는 턴은 모델 호출이 끝날 때까지 보낼 내용이 없다. 여러 장이면 1분을 넘기기도 하는데,
 * iOS 웹뷰는 60초 동안 아무 바이트도 오지 않는 요청을 끊는다(그러면 화면에는 "요청을 처리하지 못했어요"만 남는다).
 * 그 사이를 빈 줄로 메운다 — 받는 쪽(`streamAssistantTurn`)은 빈 줄을 건너뛴다.
 */
export function startStreamHeartbeat(
  send: () => void,
  intervalMs: number = STREAM_HEARTBEAT_MS
): () => void {
  const beat = () => {
    try {
      send();
    } catch {
      // 이미 닫힌 스트림이면 보낼 곳이 없다
    }
  };
  // 첫 바이트를 바로 보내 응답 헤더가 곧장 나가게 한다
  beat();
  const timer = setInterval(beat, intervalMs);
  return () => clearInterval(timer);
}
