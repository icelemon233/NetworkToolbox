import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { startMaintenance, validRequest } = require('../desktop/maintenance.cjs');
const request = () => ({
  schema: 1,
  product: 'NetworkToolbox',
  pid: process.pid,
  nonce: randomUUID(),
  action: 'exit',
  updatedAt: new Date().toISOString(),
});
test('maintenance requires this product/process, a valid nonce and a fresh request', () => {
  const value = request();
  assert.equal(validRequest(value, process.pid), true);
  for (const patch of [
    { pid: process.pid + 1 },
    { product: 'Other' },
    { nonce: 'bad' },
    { action: 'run' },
    { updatedAt: '2020-01-01T00:00:00Z' },
    { schema: 2 },
  ])
    assert.equal(validRequest({ ...value, ...patch }, process.pid), false);
});
test('busy work is allowed to finish, then a nonce requests normal exit only once', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'cinna-maintenance-'));
  let busy = true,
    exits = 0;
  const pending = [];
  const stop = startMaintenance({
    directory,
    product: { productName: 'NetworkToolbox', version: '1.0.2' },
    observe: async () => ({ healthy: true, unsaved: false, busy, windowState: 'tray' }),
    setPending: (value) => pending.push(value),
    exit: async () => {
      exits++;
    },
  });
  try {
    await fs.writeFile(path.join(directory, 'maintenance-request.json'), JSON.stringify(request()));
    await new Promise((r) => setTimeout(r, 1250));
    assert.equal(exits, 0);
    assert.ok(pending.every((v) => !v));
    busy = false;
    await new Promise((r) => setTimeout(r, 2200));
    assert.equal(exits, 1);
    const status = JSON.parse(await fs.readFile(path.join(directory, 'maintenance.json'), 'utf8'));
    assert.equal(status.windowState, 'tray');
  } finally {
    await stop();
    assert.ok(path.basename(directory).startsWith('cinna-maintenance-'));
    await fs.rm(directory, { recursive: true, force: true });
  }
});
