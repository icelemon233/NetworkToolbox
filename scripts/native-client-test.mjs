import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { NativeClient } = createRequire(import.meta.url)('../desktop/native-client.cjs');

test('a repeated or conflicting privileged mutation is rejected before it reaches the worker', async () => {
  for (const [active, next] of [
    ['config.apply', 'config.restore'],
    ['config.restore', 'config.apply'],
    ['router.apply', 'router.disconnect'],
    ['capture.start', 'capture.start'],
    ['dns.flush', 'dns.flush'],
  ]) {
    const pending = new Map([['pending', { method: active }]]);
    const client = {
      pending,
      child: {
        stdin: {
          writable: true,
          write() {
            assert.fail('duplicate sent');
          },
        },
      },
    };
    await assert.rejects(NativeClient.prototype.call.call(client, next, {}), /仍在处理中/);
    assert.equal(pending.size, 1);
  }
});
