import type { Adapter, Overview, WifiScan } from './models';
export function sameInterface(a: unknown, b: string) {
  const normalize = (id: string) => id.replace(/[{}]/g, '').toLowerCase();
  return typeof a === 'string' && !!b && normalize(a) === normalize(b);
}
export function isWireless(adapter: Adapter, overview: Overview) {
  return (
    adapter.type === 'Wireless80211' ||
    overview.wifi.some((item) => sameInterface(item.interfaceId, adapter.id))
  );
}

export function wirelessView(overview: Overview | null, scan: WifiScan | null, adapterId: string) {
  const adapter = overview?.adapters.find((item) => item.id === adapterId);
  const wireless = !!(adapter && overview && isWireless(adapter, overview));
  const connection =
    wireless && adapter?.status === 'Up'
      ? overview?.wifi.find((item) => sameInterface(item.interfaceId, adapterId))
      : undefined;
  const visible = wireless
    ? (scan?.networks.filter((n) => sameInterface(n.interfaceId, adapterId)) ?? [])
    : [];
  const current =
    connection &&
    visible.find((n) => n.connected && n.bssid.toLowerCase() === connection.bssid?.toLowerCase());
  const networks = visible.map((n) =>
    n.connected && n !== current ? { ...n, connected: false } : n,
  );
  // Recommendations aggregate the entire scan. A filtered radio cannot own that aggregate.
  const candidate =
    networks.length && networks.length === scan?.networks.length ? scan.candidates[0] : undefined;
  return { adapter, wireless, connection, current, networks, candidate };
}
