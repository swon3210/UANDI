import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  getPreviousPath,
  hasInAppPrevious,
  markNextAsPop,
  markNextAsReplace,
  markNextAsRoot,
  recordPath,
} from '../nav-history.ts';

const back = (path: string) => {
  markNextAsPop(path);
  recordPath(path);
};
const replace = (path: string) => {
  markNextAsReplace();
  recordPath(path);
};

describe('nav-history', () => {
  beforeEach(() => {
    markNextAsRoot();
    recordPath('/start');
    markNextAsRoot();
    recordPath('/dashboard');
  });

  it('직접 진입한 첫 화면은 이전 기록이 없다', () => {
    assert.equal(hasInAppPrevious(), false);
    assert.equal(getPreviousPath(), null);
  });

  it('push하면 앞 화면이 이전 기록이 된다', () => {
    recordPath('/history');
    assert.equal(getPreviousPath(), '/dashboard');
  });

  it('탭끼리 replace해도 앞 기록은 대시보드로 남는다', () => {
    recordPath('/history');
    replace('/cashflow');
    assert.equal(getPreviousPath(), '/dashboard');
  });

  it('하위 화면에 다녀오면 다녀온 화면이 아니라 원래 앞 화면이 이전 기록이다', () => {
    recordPath('/history');
    recordPath('/settings');
    back('/history');
    assert.equal(getPreviousPath(), '/dashboard');
    back('/dashboard');
    assert.equal(hasInAppPrevious(), false);
  });

  it('여러 칸을 한 번에 돌아가도 기록이 맞는다', () => {
    recordPath('/history');
    recordPath('/settings');
    recordPath('/categories');
    back('/dashboard');
    assert.equal(hasInAppPrevious(), false);
  });

  it('오버레이를 닫는 뒤로가기는 다음 이동에 영향을 주지 않는다', () => {
    recordPath('/history');
    markNextAsPop('/history');
    recordPath('/dashboard');
    assert.equal(getPreviousPath(), '/history');
  });

  it('부모로 replace하면 이전 기록을 비운다', () => {
    recordPath('/settings');
    markNextAsRoot();
    recordPath('/dashboard');
    assert.equal(hasInAppPrevious(), false);
  });
});
