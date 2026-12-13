import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const [oldRoot, newRoot, report] = process.argv.slice(2);
const directory = path.join(root, '.runtime', `data-roundtrip-${randomUUID()}`);
await fs.mkdir(directory, { recursive: true });
const packages = await fs.readdir(path.join(root, 'node_modules/.pnpm'));
const asar = require(
  path.join(
    root,
    'node_modules/.pnpm',
    packages.find((n) => n.startsWith('@electron+asar@')),
    'node_modules/@electron/asar',
  ),
);
const preferenceModules = [];
for (const [index, payload] of [oldRoot, newRoot].entries()) {
  const file = path.join(directory, `preferences-${index}.cjs`);
  await fs.writeFile(
    file,
    asar.extractFile(path.join(payload, 'resources/app.asar'), 'desktop/window-preferences.cjs'),
  );
  preferenceModules.push(require(file));
}
let preferences = await preferenceModules[0].loadWindowPreferences(directory);
await preferences.update({ theme: 'dark', closeBehavior: 'tray' });
preferences = await preferenceModules[1].loadWindowPreferences(directory);
assert.equal(preferences.get().theme, 'dark');
await preferences.update({ theme: 'light', closeBehavior: 'quit' });
preferences = await preferenceModules[0].loadWindowPreferences(directory);
assert.equal(preferences.get().theme, 'light');
assert.equal(preferences.get().closeBehavior, 'quit');
const { NativeClient } = require('../desktop/native-client.cjs');
const records = [];
for (const [index, payload] of [oldRoot, newRoot, oldRoot].entries()) {
  const client = new NativeClient({
    root: path.join(payload, 'resources/native'),
    packaged: true,
    allowLegacyName: payload === oldRoot,
    dataDirectory: path.join(directory, 'native'),
  });
  try {
    const meta = await client.call('meta');
    for (const saved of records)
      assert.deepEqual(await client.call('history.read', { id: saved.id }), saved);
    if (index < 2) {
      await client.call('ping.start', { target: '127.0.0.1', count: 1, intervalMs: 200 });
      let done = false;
      for (let i = 0; i < 100; i++) {
        const jobs = await client.call('jobs.list');
        if (jobs.some((j) => j.kind === 'ping' && j.state === 'completed')) {
          done = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      assert.ok(done, 'The loopback-only fixture completed');
      let item;
      for (let i = 0; i < 50 && !item; i++) {
        const history = await client.call('history.list');
        item = history.find((h) => !records.some((r) => r.id === h.id));
        if (!item) await new Promise((r) => setTimeout(r, 100));
      }
      assert.ok(item);
      records.push(await client.call('history.read', { id: item.id }));
    }
    assert.ok(meta.version);
  } finally {
    await client.close();
  }
}
await fs.writeFile(
  report,
  JSON.stringify(
    {
      passed: true,
      preferences: 'old -> new -> old',
      historyRecords: records.length,
      traffic: 'loopback ICMP only',
      userDataTouched: false,
    },
    null,
    2,
  ) + '\n',
);
