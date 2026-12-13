export type ToolTarget = { id: string; label: string; section?: string };
export type ToolIntent = { id: string; section?: string };

export const diagnosticsTabs = [
  { id: 'ping', label: 'Ping 与丢包' },
  { id: 'trace', label: '路由追踪' },
  { id: 'web', label: 'HTTP / TLS' },
  { id: 'ports', label: '端口检测' },
];

export const configurationTabs = [
  { id: 'dns', label: 'DNS 设置' },
  { id: 'ip', label: 'IP 与 DHCP' },
  { id: 'mtu', label: 'MTU' },
  { id: 'proxy', label: '系统用户代理' },
  { id: 'adapter', label: '网卡开关' },
  { id: 'backups', label: '配置恢复' },
];

const utilities = [
  { id: 'vendor', label: 'MAC 厂商线索' },
  { id: 'subnet', label: 'IPv4 子网计算' },
  { id: 'wake', label: 'Wake-on-LAN' },
  { id: 'public-ip', label: '公网出口与 IPv6' },
  { id: 'routes', label: '路由表' },
];
const aliases: Record<string, string[]> = {
  connection: ['网络状态', '网关', '网卡信息'],
  wifi: ['Wi-Fi', 'WLAN', '无线网络', '信号', 'SSID', 'BSSID', '频宽'],
  dns: ['域名解析', 'nslookup'],
  speed: ['带宽', 'speedtest'],
  lan: ['LAN', '设备发现'],
  connections: ['TCP', 'UDP', '进程流量', 'PID'],
  router: ['路由器设置'],
  capture: ['抓包', 'pcap', 'Packet Monitor'],
  history: ['快照', '历史记录'],
  tasks: ['后台检测'],
  settings: ['主题', '外观', '托盘'],
  'diagnostics/ping': ['延迟', '抖动', 'ICMP'],
  'diagnostics/trace': ['traceroute', 'tracert', '路由跟踪'],
  'diagnostics/web': ['HTTPS', '证书', '握手', 'SSL'],
  'diagnostics/ports': ['port'],
  'config/dns': ['DNS 服务器'],
  'config/ip': ['静态 IP', 'IPv4 设置'],
  'config/proxy': ['代理服务器', 'PAC', 'proxy'],
  'config/adapter': ['适配器开关'],
  'config/backups': ['配置备份'],
  'tools/vendor': ['OUI'],
  'tools/subnet': ['子网掩码', 'CIDR'],
  'tools/wake': ['WOL', '网络唤醒'],
  'tools/public-ip': ['公网 IP', '出口地址'],
};
function normalize(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s‐‑–—\-_/]+/g, '');
}
export function findTools(items: ToolTarget[], search: string): ToolTarget[] {
  const query = normalize(search);
  if (!query) return items;
  const sections = { diagnostics: diagnosticsTabs, config: configurationTabs, tools: utilities };
  const extra = Object.entries(sections).flatMap(([id, tabs]) =>
    tabs.map((tab) => ({ id, label: tab.label, section: tab.id })),
  );
  return [...items, ...extra].filter((item) => {
    const key = item.section ? item.id + '/' + item.section : item.id;
    return [item.label, ...(aliases[key] ?? [])].some((text) => normalize(text).includes(query));
  });
}
