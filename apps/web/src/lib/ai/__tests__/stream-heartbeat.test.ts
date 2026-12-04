import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { STREAM_HEARTBEAT_MS, startStreamHeartbeat } from '../stream-heartbeat';

describe('startStreamHeartbeat', () => {
  it('바로 한 번 보내고, 멈출 때까지 간격마다 보낸다', () => {
    mock.timers.enable({ apis: ['setInterval'] });
    try {
      let sent = 0;
      const stop = startStreamHeartbeat(() => {
        sent += 1;
      });
      assert.equal(sent, 1);

      mock.timers.tick(STREAM_HEARTBEAT_MS * 6); // 1분 동안 조용한 파싱
      assert.equal(sent, 7);

      stop();
      mock.timers.tick(STREAM_HEARTBEAT_MS * 3);
      assert.equal(sent, 7);
    } finally {
      mock.timers.reset();
    }
  });

  it('보내다 실패해도(닫힌 스트림) 던지지 않는다', () => {
    mock.timers.enable({ apis: ['setInterval'] });
    try {
      const stop = startStreamHeartbeat(() => {
        throw new TypeError('Invalid state: Controller is already closed');
      });
      assert.doesNotThrow(() => mock.timers.tick(STREAM_HEARTBEAT_MS));
      stop();
    } finally {
      mock.timers.reset();
    }
  });
});
