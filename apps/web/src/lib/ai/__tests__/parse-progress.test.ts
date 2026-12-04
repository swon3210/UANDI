import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportSettled } from '../parse-progress';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

test('reportSettled: 호출이 끝나는 순서대로 진행 상황을 알린다', async () => {
  const a = deferred<string>();
  const b = deferred<string>();
  const c = deferred<string>();
  const seen: [number, number][] = [];
  const jobs = reportSettled([a.promise, b.promise, c.promise], (done, total) =>
    seen.push([done, total])
  );

  assert.deepEqual(seen, []);
  b.resolve('b');
  await b.promise;
  await Promise.resolve();
  assert.deepEqual(seen, [[1, 3]]);

  a.resolve('a');
  c.resolve('c');
  assert.deepEqual(await Promise.all(jobs), ['a', 'b', 'c']);
  assert.deepEqual(seen, [
    [1, 3],
    [2, 3],
    [3, 3],
  ]);
});

test('reportSettled: 실패한 호출도 마친 것으로 세고, 실패는 원래 약속에 그대로 남는다', async () => {
  const ok = deferred<string>();
  const bad = deferred<string>();
  const seen: number[] = [];
  const jobs = reportSettled([ok.promise, bad.promise], (done) => seen.push(done));

  bad.reject(new Error('읽지 못함'));
  ok.resolve('ok');
  const settled = await Promise.allSettled(jobs);

  assert.deepEqual(
    settled.map((r) => r.status),
    ['fulfilled', 'rejected']
  );
  assert.deepEqual(seen, [1, 2]);
});

test('reportSettled: 듣는 쪽이 없으면 아무것도 하지 않는다', async () => {
  const jobs = [Promise.resolve(1), Promise.resolve(2)];
  assert.equal(reportSettled(jobs), jobs);
});
