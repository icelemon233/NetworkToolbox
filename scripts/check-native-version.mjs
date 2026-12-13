import path from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const require = createRequire(import.meta.url);
const { NativeClient } = require('../desktop/native-client.cjs');
const [payload, version] = process.argv.slice(2);
const client = new NativeClient({
  root: path.join(payload, 'resources/native'),
  packaged: true,
  allowLegacyName: true,
  dataDirectory: path.resolve(import.meta.dirname, '../.runtime', `version-check-${randomUUID()}`),
});
try {
  if ((await client.call('meta')).version !== version) throw new Error('Native version mismatch.');
} finally {
  await client.close();
}
