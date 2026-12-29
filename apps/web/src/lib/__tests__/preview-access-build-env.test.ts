import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

// 화면은 빌드 때 미리 만들어지는데, turbo 는 turbo.json 에 적지 않은 환경변수를 빌드에 넘기지 않는다.
// 빠지면 프리뷰에서 "프리뷰 테스터 로그인" 링크만 보이고 입장 페이지는 404 로 굳는다(docs/pages/08-get-app.md).
describe('프리뷰 테스터 입장의 빌드 환경변수', () => {
  it('켜짐 여부를 정하는 환경변수가 모두 turbo.json 의 build.env 에 있다', () => {
    const source = readFileSync(new URL('../preview-access.ts', import.meta.url), 'utf8');
    const used = [...source.matchAll(/process\.env\.([A-Z_]+)/g)].map((match) => match[1]);
    const turbo = JSON.parse(
      readFileSync(new URL('../../../../../turbo.json', import.meta.url), 'utf8')
    );
    assert.deepEqual([...new Set(used)].sort(), ['PREVIEW_ALLOWED_EMAILS', 'VERCEL_ENV']);
    for (const name of used) assert.ok(turbo.tasks.build.env.includes(name), name);
  });
});
