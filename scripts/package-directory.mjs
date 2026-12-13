import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { productInputs } from './cinna-build-inputs.mjs';
const root = path.resolve(import.meta.dirname, '..');
const version = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid application version.');
for (const [area, file] of [
  ['frontend', 'dist/build-info.json'],
  ['native', '.packaging/native-build.json'],
]) {
  const saved = JSON.parse(readFileSync(path.join(root, file), 'utf8'));
  if ((await productInputs(root, area)).digest !== (saved.inputs ?? saved).digest)
    throw new Error(`${area} build is stale.`);
  for (const [file, hash] of Object.entries(saved.outputs ?? {})) {
    const { createHash } = await import('node:crypto');
    if (
      createHash('sha256')
        .update(readFileSync(path.join(root, file)))
        .digest('hex') !== hash
    )
      throw new Error('Native output changed since compilation.');
  }
}
const require = createRequire(import.meta.url);
require('electron');
const cli = require.resolve('electron-builder/out/cli/cli.js');
const result = spawnSync(
  process.execPath,
  [
    cli,
    '--win',
    '--dir',
    '--publish',
    'never',
    `--config.directories.output=.packaging/payload/${version}`,
  ],
  { cwd: root, stdio: 'inherit', windowsHide: true },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
