import { expect, it } from 'vitest';
import { findTools } from './toolSearch';
import { wirelessView } from './wireless';
import type { Overview, WifiScan } from './models';

const tools = [
  { id: 'wifi', label: '无线信道' },
  { id: 'dns', label: 'DNS 查询' },
  { id: 'tools', label: '常用工具' },
];
it.each([
  ['PING', 'diagnostics', 'ping'],
  ['http', 'diagnostics', 'web'],
  ['TLS', 'diagnostics', 'web'],
  ['端口', 'diagnostics', 'ports'],
  ['MTU', 'config', 'mtu'],
  ['IP', 'config', 'ip'],
  ['DHCP', 'config', 'ip'],
  ['子网', 'tools', 'subnet'],
  ['MAC', 'tools', 'vendor'],
  ['代理', 'config', 'proxy'],
  ['公网 IP', 'tools', 'public-ip'],
])('locates %s without running the tool', (query, id, section) => {
  expect(findTools(tools, query)[0]).toMatchObject({ id, section });
});
it('keeps the base list compact and accepts alternate Wi-Fi spellings', () => {
  expect(findTools(tools, ' ')).toEqual(tools);
  for (const query of ['Wi-Fi', 'wifi', 'Wi‑Fi', '无线', 'WLAN'])
    expect(findTools(tools, query)[0]?.id).toBe('wifi');
  expect(findTools(tools, 'DNS')[0]?.id).toBe('dns');
  expect(findTools(tools, '未命名不存在')).toHaveLength(0);
});
it('binds current Wi-Fi and neighbor records to one active radio and access point', () => {
  const overview = {
    adapters: [
      { id: '{A}', status: 'Up', type: 'Wireless80211' },
      { id: 'b', status: 'Down', type: 'Wireless80211' },
      { id: 'c', status: 'Down', type: 'Ethernet' },
    ],
    wifi: [{ interfaceId: 'a', bssid: 'AA' }],
  } as Overview;
  const scan = {
    networks: [
      { interfaceId: 'A', connected: true, bssid: 'aa' },
      { interfaceId: 'b', connected: true, bssid: 'bb' },
    ],
    candidates: [{ channel: 6 }],
  } as WifiScan;
  const active = wirelessView(overview, scan, '{A}');
  expect(active.current?.bssid).toBe('aa');
  expect(active.networks).toHaveLength(1);
  expect(active.candidate).toBeUndefined();
  const offline = wirelessView(overview, scan, 'b');
  expect(offline.current).toBeUndefined();
  expect(offline.networks[0]?.connected).toBe(false);
  const ethernet = wirelessView(overview, scan, 'c');
  expect(ethernet.wireless).toBe(false);
  expect(ethernet.networks).toHaveLength(0);
  expect(ethernet.current).toBeUndefined();
  overview.wifi = overview.wifi.map((connection) => ({ ...connection, bssid: 'other' }));
  expect(wirelessView(overview, scan, '{A}').current).toBeUndefined();
  expect(scan.networks.every((row) => row.connected)).toBe(true);
});
