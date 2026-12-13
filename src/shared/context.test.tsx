// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { AppProvider, useApp, useAction } from './context';
import { bridge } from './bridge';
import type { NativeEvent, WifiScan } from './models';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((fulfill) => {
    resolve = fulfill;
  });
  return { promise, resolve };
}
const cached = () => ({
  networks: [],
  connections: [],
  candidates: [],
  notes: [],
  timestamp: 'cached',
  visibleNetworkCount: 0,
  refreshed: false,
});
let listener: (event: NativeEvent) => void;
const detach = vi.fn();
beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  vi.spyOn(bridge, 'onEvent').mockImplementation((handler) => {
    listener = handler;
    return detach;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  detach.mockClear();
});

it('shares pending reads, prevents stale cache replacement, and keeps early tasks', async () => {
  const first = deferred<WifiScan>(),
    scan = deferred<WifiScan>(),
    jobs = deferred<unknown[]>(),
    overview = deferred<unknown>();
  const call = vi.spyOn(bridge, 'call').mockImplementation((method, params) => {
    if (method === 'overview') return overview.promise;
    if (method === 'jobs.list') return jobs.promise;
    if (method === 'wifi.scan') return params?.refresh ? scan.promise : first.promise;
    throw Error('unexpected ' + method);
  });
  const view = renderHook(() => useApp(), { wrapper: AppProvider });
  let a!: Promise<void>, b!: Promise<void>;
  await act(async () => {
    a = view.result.current.refresh();
    b = view.result.current.refresh();
    overview.resolve({ adapters: [], wifi: [] });
    await Promise.all([a, b]);
    listener({ name: 'job', data: { id: 'q', state: 'completed', kind: 'ping' } });
    jobs.resolve([
      { id: 'q', state: 'running', kind: 'ping' },
      { id: 'other', state: 'completed', kind: 'ping' },
    ]);
  });
  expect(call.mock.calls.filter((args) => args[0] === 'overview')).toHaveLength(1);
  expect(view.result.current.jobs.map((j) => j.state)).toEqual(['completed', 'completed']);
  await act(async () => {
    a = view.result.current.scan();
    b = view.result.current.scan();
    scan.resolve({ ...cached(), refreshed: true, timestamp: 'newest' });
    await Promise.all([a, b]);
    first.resolve(cached());
  });
  expect(
    call.mock.calls.filter((args) => args[0] === 'wifi.scan' && args[1]?.refresh),
  ).toHaveLength(1);
  expect(view.result.current.wifi?.timestamp).toBe('newest');
  expect(view.result.current.scanning).toBe(false);
  view.unmount();
  expect(detach).toHaveBeenCalledOnce();
});

it('a slow old detail response cannot replace the latest selection', async () => {
  vi.spyOn(bridge, 'call').mockImplementation(async (method) => {
    if (method === 'overview') return { adapters: [], wifi: [] };
    if (method === 'wifi.scan') return cached();
    return [];
  });
  const view = renderHook(() => useAction(), { wrapper: AppProvider });
  const first = deferred<string>(),
    next = deferred<string>();
  let a!: Promise<string | undefined>, b!: Promise<string | undefined>;
  await act(async () => {
    a = view.result.current.run(() => first.promise);
    b = view.result.current.run(() => next.promise);
    next.resolve('second');
    await b;
  });
  expect(view.result.current.data).toBe('second');
  expect(view.result.current.busy).toBe(true);
  await act(async () => {
    first.resolve('first');
    await a;
  });
  expect(view.result.current.data).toBe('second');
  expect(view.result.current.busy).toBe(false);
  expect(await a).toBeUndefined();
});
