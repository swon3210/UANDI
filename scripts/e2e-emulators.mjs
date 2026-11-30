#!/usr/bin/env node
/**
 * 워크트리 전용 Firebase 에뮬레이터를 띄운다.
 *
 * 여러 워크트리가 기본 포트(9099/8080/9199…)의 에뮬레이터 하나를 같이 쓰면, 한쪽 E2E 픽스처가
 * 데이터를 통째로 지워 다른 쪽 E2E·수동 테스트가 깨진다. 이 스크립트는 firebase.json 의 포트를
 * 오프셋만큼 옮긴 설정(firebase.e2e-<offset>.json, gitignore)을 만들어 별도 에뮬레이터를 띄운다.
 *
 * 사용:
 *   E2E_EMULATOR_PORT_OFFSET=10000 pnpm emulators:isolated
 *   # 다른 터미널에서 같은 오프셋으로 E2E (서버 포트도 겹치지 않게)
 *   cd apps/web && E2E_EMULATOR_PORT_OFFSET=10000 E2E_PORT=3300 pnpm exec playwright test …
 *
 * 오프셋은 워크트리마다 다르게(10000, 20000 …). 포트가 65535 를 넘지 않아야 한다.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const offset = Number(process.env.E2E_EMULATOR_PORT_OFFSET ?? process.argv[2] ?? 10000);
if (!Number.isInteger(offset) || offset <= 0) {
  console.error('✗ E2E_EMULATOR_PORT_OFFSET 는 양의 정수여야 합니다 (예: 10000)');
  process.exit(1);
}

const base = JSON.parse(readFileSync(join(ROOT, 'firebase.json'), 'utf8'));
const shift = (port) => {
  const next = port + offset;
  if (next > 65535) {
    console.error(`✗ 포트 ${port}+${offset} 가 65535 를 넘습니다. 오프셋을 줄이세요.`);
    process.exit(1);
  }
  return next;
};

const emulators = { ...base.emulators };
for (const name of ['auth', 'firestore', 'storage', 'functions', 'ui']) {
  if (emulators[name]?.port)
    emulators[name] = { ...emulators[name], port: shift(emulators[name].port) };
}
// 기본 포트를 쓰는 내부 포트도 옮겨야 공용 에뮬레이터와 부딪히지 않는다
emulators.hub = { port: shift(4400) };
emulators.logging = { port: shift(4500) };
emulators.eventarc = { port: shift(9299) };
emulators.firestore = { ...emulators.firestore, websocketPort: shift(9150) };

const configFile = `firebase.e2e-${offset}.json`;
// 규칙·인덱스 경로가 상대 경로라 설정 파일은 repo 루트에 둔다
writeFileSync(join(ROOT, configFile), `${JSON.stringify({ ...base, emulators }, null, 2)}\n`);

console.log(`▶ 전용 에뮬레이터 (offset ${offset}) — ${configFile}`);
console.log(
  `  auth ${emulators.auth.port} · firestore ${emulators.firestore.port} · storage ${emulators.storage.port} · functions ${emulators.functions.port} · ui ${emulators.ui.port}`
);
console.log(
  `  E2E: E2E_EMULATOR_PORT_OFFSET=${offset} (E2E_PORT 도 다른 워크트리와 겹치지 않게)\n`
);

const build = spawnSync('npm', ['--prefix', 'functions', 'run', 'build'], {
  cwd: ROOT,
  stdio: 'inherit',
});
if (build.status !== 0) process.exit(build.status ?? 1);

const child = spawn(
  'firebase',
  [
    'emulators:start',
    '--config',
    configFile,
    '--project',
    'uandi-test',
    '--only',
    'auth,firestore,storage,functions',
  ],
  { cwd: ROOT, stdio: 'inherit' }
);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 0));
