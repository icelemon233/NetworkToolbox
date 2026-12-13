import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { placeMenu } = require('../desktop/tray-menu-layout.cjs');

test('tray menu stays in the work area at every corner, including negative monitors', () => {
  for (const area of [
    { x: 0, y: 0, width: 1920, height: 1040 },
    { x: -2560, y: -720, width: 2560, height: 1400 },
  ]) {
    for (const x of [area.x, area.x + area.width])
      for (const y of [area.y, area.y + area.height]) {
        const actual = placeMenu({ width: 220.4, height: 137.2 }, { x, y }, area);
        assert.ok(actual.x >= area.x && actual.y >= area.y);
        assert.ok(actual.x + actual.width <= area.x + area.width);
        assert.ok(actual.y + actual.height <= area.y + area.height);
        assert.equal(actual.width, 221);
        assert.equal(actual.height, 138);
      }
  }
});

test('oversized text cannot place the menu outside a small work area', () => {
  const area = { x: -320, y: 40, width: 320, height: 480 };
  assert.deepEqual(placeMenu({ width: 900, height: 800 }, { x: -1, y: 520 }, area), area);
});
