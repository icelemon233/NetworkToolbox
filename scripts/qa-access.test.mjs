import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import fs from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { assertReadOnlyQaCall, loadUiQaFixtures } = require('../desktop/qa-access.cjs');
const { uiQaSession } = require('../desktop/window-shell.cjs');

test('native read-only UI cases require a separately selected QA profile', () => {
  assert.throws(() => uiQaSession(['--ui-qa-native-readonly'], os.tmpdir()), /--ui-qa/);
  const directory = path.join(os.tmpdir(), 'network-readonly-case');
  const session = uiQaSession(
    ['--ui-qa', '--ui-qa-native-readonly', `--user-data-dir=${directory}`],
    os.tmpdir(),
  );
  assert.equal(session.directory, directory);
  assert.equal(session.nativeReadOnly, true);
  const fixtureFile = path.join(os.tmpdir(), 'network-ui-fixture.json');
  assert.throws(() => uiQaSession([`--ui-qa-fixtures=${fixtureFile}`], os.tmpdir()), /--ui-qa/);
  assert.throws(
    () =>
      uiQaSession(
        [
          '--ui-qa',
          '--ui-qa-native-readonly',
          `--ui-qa-fixtures=${fixtureFile}`,
          `--user-data-dir=${directory}`,
        ],
        os.tmpdir(),
      ),
    /分开运行/,
  );
});

test('synthetic UI fixtures preserve record identities and reject state-changing calls', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'toolbox-ui-fixture-'));
  const file = path.join(directory, 'fixture.json');
  try {
    await fs.writeFile(
      file,
      JSON.stringify({
        meta: { version: 'test' },
        overview: { adapters: [{ id: 'synthetic' }] },
        'jobs.list': [{ id: 'sample-job', kind: 'wifi' }],
        'history.read': { 'record-a': { id: 'record-a' } },
        __samples: { 'sample-job': [{ quality: 70 }] },
      }),
    );
    const fixtures = await loadUiQaFixtures(file);
    const overview = fixtures.call('overview');
    overview.adapters[0].id = 'changed';
    assert.equal(fixtures.call('overview').adapters[0].id, 'synthetic');
    assert.equal(fixtures.call('history.read', { id: 'record-a' }).id, 'record-a');
    assert.throws(() => fixtures.call('history.read', { id: 'missing' }), /不存在/);
    assert.throws(() => fixtures.call('config.apply'), /已停用/);
    assert.equal(fixtures.events[0].data.jobId, 'sample-job');
    await fs.writeFile(file, JSON.stringify({ 'config.apply': { success: true } }));
    await assert.rejects(loadUiQaFixtures(file), /未允许的方法/);
  } finally {
    await fs.rm(file, { force: true });
    await fs.rmdir(directory);
  }
});

test('read-only UI calls can load actual status and cached Wi-Fi without permitting mutations', () => {
  for (const method of ['meta', 'overview', 'routes', 'jobs.list', 'history.list'])
    assert.doesNotThrow(() => assertReadOnlyQaCall(method));
  assert.doesNotThrow(() => assertReadOnlyQaCall('wifi.scan', { refresh: false }));
  for (const params of [{}, { refresh: true }])
    assert.throws(() => assertReadOnlyQaCall('wifi.scan', params), /主动扫描/);
  for (const method of ['config.apply', 'router.login', 'capture.start', 'ping', 'history.delete'])
    assert.throws(() => assertReadOnlyQaCall(method), /只读验收/);
});
