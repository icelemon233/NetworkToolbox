import type { Adapter, Job, Overview, WifiScan } from './models';

export type Counters = { id: string; time: number; down: number; up: number };

export function counterSample(adapter: Adapter, time: number): Counters | null {
  const { receivedBytes, sentBytes } = adapter;
  if (
    adapter.status !== 'Up' ||
    receivedBytes === null ||
    sentBytes === null ||
    !Number.isFinite(receivedBytes) ||
    !Number.isFinite(sentBytes) ||
    receivedBytes < 0 ||
    sentBytes < 0 ||
    !Number.isFinite(time)
  )
    return null;
  return { id: adapter.id, time, down: receivedBytes, up: sentBytes };
}

export function transferRate(last: Counters | null, current: Counters | null) {
  if (!last || !current || last.id !== current.id) return null;
  const seconds = (current.time - last.time) / 1000;
  if (seconds <= 0 || seconds > 12 || current.down < last.down || current.up < last.up) return null;
  return {
    time: current.time,
    down: (current.down - last.down) / seconds,
    up: (current.up - last.up) / seconds,
  };
}

// Events can arrive while the initial list is being read. Keep the newer event and
// only fill missing identities from the startup response.
export function mergeInitialJobs(events: Job[], snapshot: Job[]) {
  const ids = new Set(events.map((j) => j.id));
  return [...events, ...snapshot.filter((j) => !ids.has(j.id))];
}

export function validOverview(value: Overview): boolean {
  return (
    !!value &&
    Array.isArray(value.adapters) &&
    Array.isArray(value.wifi) &&
    value.adapters.every(
      (a) =>
        typeof a?.id === 'string' &&
        typeof a.status === 'string' &&
        Array.isArray(a.gateways) &&
        Array.isArray(a.dns) &&
        Array.isArray(a.addresses) &&
        a.addresses.every((x) => typeof x?.address === 'string') &&
        [...a.gateways, ...a.dns].every((address) => typeof address === 'string'),
    ) &&
    value.wifi.every((w) => typeof w?.interfaceId === 'string')
  );
}

export function validScan(value: WifiScan): boolean {
  return (
    !!value &&
    Array.isArray(value.networks) &&
    Array.isArray(value.connections) &&
    Array.isArray(value.candidates) &&
    Array.isArray(value.notes) &&
    value.networks.every(
      (n) =>
        typeof n?.interfaceId === 'string' &&
        typeof n.ssid === 'string' &&
        typeof n.bssid === 'string' &&
        Number.isFinite(n.rssi) &&
        Number.isFinite(n.channel),
    )
  );
}
