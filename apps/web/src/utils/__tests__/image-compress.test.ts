import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseImageMaxLongSide } from '@/utils/image-compress';

describe('parseImageMaxLongSide', () => {
  it('일반 사진은 긴 변 1920으로 줄인다', () => {
    assert.equal(parseImageMaxLongSide(3000, 4000), 1920);
    assert.equal(parseImageMaxLongSide(4000, 3000), 1920);
  });

  it('세로로 긴 캡처는 폭 1080을 지키는 지점에서 멈춘다', () => {
    assert.equal(parseImageMaxLongSide(1080, 6000), 6000);
    assert.equal(parseImageMaxLongSide(2160, 8000), 4000);
  });

  it('긴 변은 6000을 넘지 않는다', () => {
    assert.equal(parseImageMaxLongSide(1080, 9000), 6000);
  });

  it('이미 작은 이미지는 키우지 않는다', () => {
    assert.equal(parseImageMaxLongSide(800, 1200), 1200);
  });

  it('크기를 알 수 없으면 기본값 1920', () => {
    assert.equal(parseImageMaxLongSide(0, 0), 1920);
  });
});
