import { describe, expect, it } from 'vitest';
import {
  counterSample,
  transferRate,
  mergeInitialJobs,
  validOverview,
  validScan,
} from './telemetry';
import type { Adapter, Job, Overview, WifiScan } from './models';

const adapter: Adapter = {
  id: 'wifi',
  name: 'WiFi',
  description: 'Fixture',
  type: 'Wireless80211',
  status: 'Up',
  speedMbps: 1200,
  mac: '',
  index: 1,
  addresses: [],
  gateways: [],
  dns: [],
  receivedBytes: 4000,
  sentBytes: 600,
};
const point = counterSample(adapter, 1000);

describe('adapter rate measurements', () => {
  it('uses both counters from one device over the measured interval', () => {
    const now = counterSample({ ...adapter, receivedBytes: 5800, sentBytes: 1200 }, 4000);
    expect(transferRate(point, now)).toEqual({ time: 4000, down: 600, up: 200 });
    expect(transferRate(point, counterSample(adapter, 2000))).toEqual({
      time: 2000,
      down: 0,
      up: 0,
    });
  });
  it('does not draw missing data or counter resets as throughput', () => {
    for (const sample of [
      { receivedBytes: null },
      { sentBytes: null },
      { status: 'Down' },
      { receivedBytes: Infinity },
      { sentBytes: -1 },
    ]) {
      expect(counterSample({ ...adapter, ...sample }, 2000)).toBeNull();
    }
    for (const next of [
      null,
      counterSample(adapter, 1000),
      counterSample(adapter, 50000),
      counterSample({ ...adapter, id: 'ethernet' }, 2000),
      counterSample({ ...adapter, sentBytes: 1 }, 2000),
    ]) {
      expect(transferRate(point, next)).toBeNull();
    }
  });
});
it('initial results cannot roll back a newer task status', () => {
  const latest: Job = {
    id: 'one',
    kind: 'ping',
    title: 'demo',
    state: 'completed',
    startedAt: '2026-01-01',
    progress: 100,
    result: null,
    error: null,
  };
  const old: Job = { ...latest, state: 'running', progress: 0 };
  const other = { ...old, id: 'second' };
  expect(mergeInitialJobs([latest], [old, other])).toEqual([latest, other]);
});
it('rejects partial network responses before presenting connection health', () => {
  const value = { adapters: [adapter], wifi: [] } as unknown as Overview;
  expect(validOverview(value)).toBe(true);
  expect(
    validOverview({
      ...value,
      adapters: [{ ...adapter, addresses: [null] }],
    } as unknown as Overview),
  ).toBe(false);
  expect(validOverview({ ...value, wifi: [{}] } as unknown as Overview)).toBe(false);
  expect(
    validScan({ networks: [], connections: [], candidates: [], notes: [] } as unknown as WifiScan),
  ).toBe(true);
  expect(
    validScan({
      networks: [null],
      connections: [],
      candidates: [],
      notes: [],
    } as unknown as WifiScan),
  ).toBe(false);
});
