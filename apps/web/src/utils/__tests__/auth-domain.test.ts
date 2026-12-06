import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveAuthDomain } from '../auth-domain';

const configured = 'uandi-web.vercel.app';
const projectId = 'uandi-55ee4';
const resolve = (host: string | undefined) => resolveAuthDomain({ host, configured, projectId });

describe('resolveAuthDomain', () => {
  it('자체 도메인으로 접속하면 그 도메인에서 로그인한다', () => {
    assert.equal(resolve('mallang.dev'), 'mallang.dev');
  });

  it('프로덕션 vercel 도메인은 설정값을 그대로 쓴다', () => {
    assert.equal(resolve('uandi-web.vercel.app'), 'uandi-web.vercel.app');
  });

  it('그 밖의 vercel 도메인(Preview·어드민)은 firebaseapp.com 으로 넘긴다', () => {
    assert.equal(resolve('uandi-web-preview.vercel.app'), 'uandi-55ee4.firebaseapp.com');
    assert.equal(resolve('uandi-admin.vercel.app'), 'uandi-55ee4.firebaseapp.com');
  });

  it('localhost 는 설정값을 그대로 쓴다', () => {
    assert.equal(resolve('localhost'), 'uandi-web.vercel.app');
  });

  it('자체 도메인을 흉내 낸 다른 호스트는 자체 도메인으로 보지 않는다', () => {
    assert.equal(resolve('mallang.dev.evil.example'), 'uandi-web.vercel.app');
    assert.equal(resolve('notmallang.dev'), 'uandi-web.vercel.app');
  });

  it('서버(호스트 없음)나 설정이 빠진 경우 설정값을 그대로 돌려준다', () => {
    assert.equal(resolve(undefined), 'uandi-web.vercel.app');
    assert.equal(
      resolveAuthDomain({ host: 'mallang.dev', configured: undefined, projectId }),
      undefined
    );
  });
});
