import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enqueueTurn } from '../turn-queue';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('enqueueTurn: 앞 턴이 끝난 뒤에 다음 턴을 시작한다', async () => {
  const log: string[] = [];
  let finishFirst!: () => void;
  const first = enqueueTurn('u1', async () => {
    log.push('first:start');
    await new Promise<void>((resolve) => (finishFirst = resolve));
    log.push('first:end');
  });
  const second = enqueueTurn('u1', async () => {
    log.push('second:start');
  });

  await tick();
  assert.deepEqual(log, ['first:start']);

  finishFirst();
  await Promise.all([first, second]);
  assert.deepEqual(log, ['first:start', 'first:end', 'second:start']);
});

test('enqueueTurn: 앞 턴이 던져도 다음 턴은 처리한다', async () => {
  const log: string[] = [];
  const original = console.error;
  console.error = () => {};
  try {
    const first = enqueueTurn('u2', async () => {
      throw new Error('실패');
    });
    const second = enqueueTurn('u2', async () => {
      log.push('second');
    });
    await Promise.all([first, second]);
  } finally {
    console.error = original;
  }
  assert.deepEqual(log, ['second']);
});

test('enqueueTurn: 계정이 다르면 서로 기다리지 않는다', async () => {
  const log: string[] = [];
  let finishA!: () => void;
  const a = enqueueTurn('a', async () => {
    await new Promise<void>((resolve) => (finishA = resolve));
    log.push('a');
  });
  await enqueueTurn('b', async () => {
    log.push('b');
  });
  assert.deepEqual(log, ['b']);
  finishA();
  await a;
  assert.deepEqual(log, ['b', 'a']);
});
