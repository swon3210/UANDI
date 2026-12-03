import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  isPreviewAccessEnabled,
  isPreviewAccessRequest,
  isPreviewAllowedEmail,
  previewAccessHref,
} from '@/lib/preview-access';

const ENV_KEYS = ['PREVIEW_ALLOWED_EMAILS', 'VERCEL_ENV'] as const;
const original = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

function setEnv(values: Partial<Record<(typeof ENV_KEYS)[number], string>>) {
  for (const key of ENV_KEYS) {
    if (values[key] === undefined) delete process.env[key];
    else process.env[key] = values[key];
  }
}

afterEach(() => setEnv(original as Partial<Record<(typeof ENV_KEYS)[number], string>>));

describe('isPreviewAccessEnabled', () => {
  it('등록된 이메일이 없으면 꺼져 있다', () => {
    setEnv({});
    assert.equal(isPreviewAccessEnabled(), false);
    setEnv({ PREVIEW_ALLOWED_EMAILS: ' , ' });
    assert.equal(isPreviewAccessEnabled(), false);
  });

  it('이메일이 있으면 프리뷰·로컬에서 켜진다', () => {
    setEnv({ PREVIEW_ALLOWED_EMAILS: 'a@test.com', VERCEL_ENV: 'preview' });
    assert.equal(isPreviewAccessEnabled(), true);
    setEnv({ PREVIEW_ALLOWED_EMAILS: 'a@test.com' });
    assert.equal(isPreviewAccessEnabled(), true);
  });

  it('프로덕션 배포에서는 이메일이 있어도 꺼진다', () => {
    setEnv({ PREVIEW_ALLOWED_EMAILS: 'a@test.com', VERCEL_ENV: 'production' });
    assert.equal(isPreviewAccessEnabled(), false);
    assert.equal(isPreviewAccessRequest({ pathname: '/', previewCookie: '1' }), false);
    assert.equal(
      isPreviewAccessRequest({ pathname: '/preview-access', previewCookie: undefined }),
      false
    );
  });
});

describe('isPreviewAllowedEmail', () => {
  it('대소문자·앞뒤 공백을 무시하고 목록과 정확히 맞는 이메일만 허용한다', () => {
    setEnv({ PREVIEW_ALLOWED_EMAILS: 'Tester@Test.com, second@test.com' });
    assert.equal(isPreviewAllowedEmail('tester@test.com'), true);
    assert.equal(isPreviewAllowedEmail(' SECOND@test.com '), true);
    assert.equal(isPreviewAllowedEmail('other@test.com'), false);
    assert.equal(isPreviewAllowedEmail('tester@test.com.evil.com'), false);
    assert.equal(isPreviewAllowedEmail(''), false);
    assert.equal(isPreviewAllowedEmail(undefined), false);
  });
});

describe('isPreviewAccessRequest', () => {
  it('입장 페이지 자신과 쿠키가 있는 요청만 통과시킨다', () => {
    setEnv({ PREVIEW_ALLOWED_EMAILS: 'a@test.com', VERCEL_ENV: 'preview' });
    assert.equal(
      isPreviewAccessRequest({ pathname: '/preview-access', previewCookie: undefined }),
      true
    );
    assert.equal(isPreviewAccessRequest({ pathname: '/inner/cashbook', previewCookie: '1' }), true);
    assert.equal(
      isPreviewAccessRequest({ pathname: '/inner/cashbook', previewCookie: undefined }),
      false
    );
    assert.equal(
      isPreviewAccessRequest({ pathname: '/inner/cashbook', previewCookie: '0' }),
      false
    );
    assert.equal(
      isPreviewAccessRequest({ pathname: '/preview-access/extra', previewCookie: undefined }),
      false
    );
  });
});

describe('previewAccessHref', () => {
  it('가려던 경로가 있으면 next 로 이어 준다', () => {
    assert.equal(previewAccessHref('/'), '/preview-access');
    assert.equal(
      previewAccessHref('/inner/cashbook/history?month=2026-11'),
      '/preview-access?next=%2Finner%2Fcashbook%2Fhistory%3Fmonth%3D2026-11'
    );
  });
});
