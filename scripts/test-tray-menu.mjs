import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const directory = path.join(root, '.runtime', `tray-regression-${randomUUID()}`);
const environment = { ...process.env };
delete environment.ELECTRON_RUN_AS_NODE;
const bundleArgument = process.argv[2] ? [`--bundle=${path.resolve(process.argv[2])}`] : [];
const run = spawnSync(
  require('electron'),
  [
    path.join(root, 'scripts/tray-menu-regression.cjs'),
    `--qa-directory=${directory}`,
    ...bundleArgument,
  ],
  { cwd: root, env: environment, windowsHide: true, timeout: 20000, encoding: 'utf8' },
);
if (run.error) throw run.error;
const report = JSON.parse(await fs.readFile(path.join(directory, 'tray-result.json'), 'utf8'));
assert.equal(run.status, 0, JSON.stringify(report));
assert.equal(report.passed, true, JSON.stringify(report));
console.log(`PASS hidden tray renderer opens repeatedly without DevTools: ${directory}`);
