// Kiểm thử chu kỳ làm mới và gộp yêu cầu đồng bộ.
import assert from 'node:assert/strict';
import test from 'node:test';
import { coalesce, pollingDelay } from '../src/student/features/network/syncPolicy.ts';

test('idle sockets use slow reconciliation and disconnection restores fast polling', () => {
  for (const [channel, fallback] of [['chat',3000], ['deals',4000], ['summary',5000]]) {
    assert.equal(pollingDelay(true, channel), 30000);
    assert.equal(pollingDelay(false, channel), fallback);
  }
});

test('events arriving during a refresh cause a single trailing read with the latest state', async () => {
  let value = 0;
  const reads = [];
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  const refresh = coalesce(async () => { reads.push(value); await wait; });
  const first = refresh();
  for (value = 1; value < 10; value++) void refresh();
  assert.deepEqual(reads, [0]);
  release();
  await first;
  assert.deepEqual(reads, [0, 10]);
  await refresh();
  assert.deepEqual(reads, [0, 10, 10]);
});
