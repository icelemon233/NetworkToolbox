import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..');
const options = {};
const extraFiles = [];
for (let i = 2; i < process.argv.length; i++) {
  if (['--context', '--payload'].includes(process.argv[i]))
    options[process.argv[i].slice(2)] = process.argv[++i];
  else extraFiles.push(process.argv[i]);
}
const context = options.context
  ? JSON.parse((await fs.readFile(options.context, 'utf8')).replace(/^\uFEFF/, ''))
  : null;
const state = context
  ? null
  : JSON.parse(await fs.readFile(path.join(root, '.packaging/state.json'), 'utf8'));
const current = state?.targets['windows/x64/stable']?.current;
const sourceRoot = context?.validationRoot ?? root;
const payloadRoot = options.payload ?? context?.payload ?? current?.payload;
if (!payloadRoot) throw new Error('A validated delivery context is required.');
const require = createRequire(import.meta.url);
const packages = await fs.readdir(path.join(root, 'node_modules/.pnpm'));
const asarPackage = packages.find((name) => name.startsWith('@electron+asar@'));
assert.ok(asarPackage, 'electron-builder ASAR tooling is missing');
const asar = require(
  path.join(root, 'node_modules/.pnpm', asarPackage, 'node_modules/@electron/asar'),
);
const source = JSON.parse(await fs.readFile(path.join(sourceRoot, 'package.json'), 'utf8'));
const { NativeClient } = require('../desktop/native-client.cjs');
const client = new NativeClient({
  root: path.join(payloadRoot, 'resources/native'),
  packaged: true,
  dataDirectory: path.join(root, '.runtime/package-verification'),
});
try {
  assert.equal(
    (await client.call('meta')).version,
    source.version,
    'Packaged native worker version differs from the product version',
  );
} finally {
  await client.close();
}
const packedFile = path.join(payloadRoot, 'resources/app.asar');
async function verifyRenderer(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await verifyRenderer(file);
    else {
      const relative = path.relative(sourceRoot, file);
      assert.ok(
        (await fs.readFile(file)).equals(asar.extractFile(packedFile, relative)),
        `${relative} in ASAR differs from the current renderer build`,
      );
    }
  }
}
await verifyRenderer(path.join(sourceRoot, 'dist'));
const setup = context?.installer ?? current?.installer;
const recordFile = context?.buildRecord ?? path.join(current.bundle, 'installer.build.json');
const installer = JSON.parse((await fs.readFile(recordFile, 'utf8')).replace(/^\uFEFF/, ''));
assert.equal(installer.engine, 'Inno Setup');
assert.equal(installer.version, source.version);
for (const manifest of installer.files) {
  const file = path.resolve(payloadRoot, manifest.path);
  const relative = path.relative(path.resolve(payloadRoot), file);
  assert.ok(
    relative && !relative.startsWith('..') && !path.isAbsolute(relative),
    'Payload path escapes the application',
  );
  assert.equal(
    createHash('sha256')
      .update(await fs.readFile(file))
      .digest('hex'),
    manifest.sha256,
    manifest.path + ' differs from installer payload',
  );
}
const identity = JSON.parse(asar.extractFile(packedFile, 'desktop/product.json'));
const generatedIdentity = JSON.parse(
  await fs.readFile(path.join(sourceRoot, 'desktop/product.json'), 'utf8'),
);
assert.deepEqual(identity, {
  productName: source.build.productName,
  version: source.version,
  developer: source.author,
  windowTheme: generatedIdentity.windowTheme,
});
for (const name of source.build.files
  .filter((file) => /^desktop\/[^/]+\.(?:cjs|json)$/.test(file))
  .map((file) => file.slice('desktop/'.length))) {
  assert.ok(
    (await fs.readFile(path.join(sourceRoot, 'desktop', name))).equals(
      asar.extractFile(packedFile, `desktop/${name}`),
    ),
    `desktop/${name} in ASAR differs from the current host`,
  );
}
for (const name of ['icon.png', 'icon.ico', 'tray.png']) {
  assert.ok(
    (await fs.readFile(path.join(sourceRoot, 'assets', name))).equals(
      asar.extractFile(packedFile, 'assets/' + name),
    ),
    name + ' in ASAR differs from the confirmed brand resource',
  );
}
assert.ok(
  !asar
    .listPackage(packedFile)
    .some(
      (name) =>
        name.includes('portrait-source') ||
        name.includes('network-source') ||
        name.includes('installer-files'),
    ),
);
const ico = await fs.readFile(path.join(sourceRoot, 'assets/icon.ico'));
assert.ok(
  ico.equals(
    await fs.readFile(path.join(payloadRoot, 'resources', `app-icon-${source.version}.ico`)),
  ),
  'Versioned shortcut icon differs from the confirmed artwork',
);
const count = ico.readUInt16LE(4);
const layers = Array.from({ length: count }, (_, i) => {
  const entry = 6 + i * 16;
  return ico.subarray(
    ico.readUInt32LE(entry + 12),
    ico.readUInt32LE(entry + 12) + ico.readUInt32LE(entry + 8),
  );
});
for (const file of [
  path.join(payloadRoot, 'NetworkToolbox.exe'),
  path.join(payloadRoot, 'resources/native/NetworkToolbox - 网络诊断与配置.exe'),
  setup,
  ...extraFiles,
]) {
  const bytes = await fs.readFile(path.resolve(root, file));
  const matches = layers.filter((layer) => bytes.indexOf(layer) >= 0).length;
  assert.ok(matches > 0, `${path.basename(file)} does not embed the current icon images`);
  console.log(`PASS ${path.basename(file)} embeds ${matches}/${count} current ICO image layers`);
}
console.log(
  `PASS packaged ${identity.productName} ${identity.version}: identity, artwork and source exclusion`,
);
