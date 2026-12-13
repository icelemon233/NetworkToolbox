import { useState } from 'react';
import { LinkArt } from './LinkArt';
import { wirelessView } from '../shared/wireless';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ChartSpline,
  ChevronRight,
  Globe,
  History,
  Network,
  RotateCw,
  Wifi,
} from 'lucide-react';
import { Hub, HubLink } from '../cinna/Hub';
import { useApp } from '../shared/context';
import { Select } from '../shared/ui';
import { row } from '../shared/models';
const rateText = (value: number | undefined) => {
  if (value == null || !Number.isFinite(value) || value < 0) return ['—', 'Mbps'];
  const number = value * 8;
  let scale = 1e6,
    unit = 'Mbps';
  if (number >= 1e9) {
    scale = 1e9;
    unit = 'Gbps';
  } else if (number > 0 && number < 1e6) {
    scale = 1e3;
    unit = 'Kbps';
  }
  return [
    (number / scale).toLocaleString('zh-CN', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }),
    unit,
  ];
};
function Throughput({ rates }: { rates: { time: number; down: number; up: number }[] }) {
  const end = rates.at(-1)?.time ?? 0;
  const max = Math.max(1, ...rates.flatMap((item) => [item.down, item.up]));
  const interval = Math.max(1, end - (rates[0]?.time ?? end));
  const line = (direction: 'down' | 'up') =>
    rates
      .map((s, i) => {
        const prev = rates[i - 1],
          gap = !prev || s.time - prev.time > 12000;
        return (
          (gap ? 'M' : 'L') +
          (2 + ((s.time - (end - interval)) * 116) / interval).toFixed(1) +
          ' ' +
          (40 - (s[direction] / max) * 36).toFixed(1)
        );
      })
      .join(' ');
  if (rates.length < 2) return null;
  return (
    <svg viewBox="0 0 120 44" aria-hidden="true" fill="none">
      <path d={line('down')} stroke="var(--cn-violet)" strokeWidth="2.1" strokeLinecap="round" />
      <path d={line('up')} stroke="var(--cn-mint)" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
export function NetworkHome() {
  const app = useApp();
  const [upload, setUpload] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await app.refresh();
    } finally {
      setRefreshing(false);
    }
  };
  const o = app.overview;
  const { adapter: a, connection: c, wireless, current } = wirelessView(o, app.wifi, app.adapterId);
  const up = Boolean(a?.status === 'Up' && !app.overviewError);
  const rate = up ? app.rates.at(-1) : undefined;
  const [major, unit] = rateText(upload ? rate?.up : rate?.down),
    [minor, sunit] = rateText(upload ? rate?.down : rate?.up);
  const MainArrow = upload ? ArrowUp : ArrowDown;
  const OtherArrow = upload ? ArrowDown : ArrowUp;
  const gateway = a?.gateways.find((value) => !value.includes(':')) ?? a?.gateways[0] ?? null;
  const lastPing = gateway
    ? app.jobs.find(
        (j) => j.kind === 'ping' && j.state === 'completed' && row(j.result).target === gateway,
      )
    : null;
  const rtt = lastPing ? row(lastPing.result).averageMs : null;
  const pick = (id: string) => () => app.go(id);
  const Icon = wireless ? Wifi : Network;
  const cards = (
    <>
      <HubLink
        title="网络详情"
        tone="violet"
        icon={<ChartSpline />}
        onClick={pick('connection')}
        testId="nav-connection"
        value={up ? '已连接' : '未连接'}
        chart={<Throughput rates={app.rates} />}
      />
      <HubLink
        title="无线信道"
        icon={<Wifi />}
        onClick={pick('wifi')}
        testId="nav-wifi"
        value={current?.channel ?? '查看'}
        unit={current?.channel ? current.band : ''}
      />
      <HubLink
        title="连通性诊断"
        tone="warm"
        icon={<Activity />}
        onClick={pick('diagnostics')}
        testId="nav-diagnostics"
        value={typeof rtt === 'number' ? Math.round(rtt) : '诊断'}
        unit={typeof rtt === 'number' ? 'ms · 上次网关' : ''}
      />
    </>
  );
  return (
    <Hub
      label="网络总览"
      actions={cards}
      art={
        <LinkArt
          wifi={wireless}
          quality={up ? (c?.quality ?? null) : null}
          connected={up}
          speed={a?.speedMbps ?? null}
          traffic={rate}
          upload={upload}
          switchDirection={() => setUpload((show) => !show)}
          refresh={() => void refresh()}
          refreshing={refreshing}
        />
      }
    >
      <div className="network-selector">
        <Icon aria-hidden="true" size={21} />
        {o?.adapters.length ? (
          <Select
            aria-label="当前网络适配器"
            value={app.adapterId}
            onValueChange={app.setAdapterId}
          >
            {o.adapters.map((net) => (
              <option key={net.id} value={net.id}>
                {net.name}
                {net.status === 'Up' ? ' · 已连接' : ''}
              </option>
            ))}
          </Select>
        ) : (
          <span>{o ? '没有可用适配器' : app.overviewError ? '读取失败' : '正在读取连接'}</span>
        )}
        <button
          type="button"
          className="cn-plain"
          aria-label="刷新连接"
          title="刷新连接"
          onClick={() => void refresh()}
          disabled={refreshing}
        >
          <RotateCw aria-hidden="true" />
        </button>
      </div>
      <h1>
        <MainArrow aria-hidden="true" />
        {upload ? '实时上传' : '实时下载'}
      </h1>
      <div className="cn-value">
        {major}
        <small>{unit}</small>
      </div>
      <div className="uplink">
        <OtherArrow size={18} />
        {upload ? '下载 ' : '上传 '}
        <b>
          {minor} {sunit}
        </b>
      </div>
      <div className="net-actions">
        <button
          type="button"
          className="cn-plain net-primary"
          data-testid="nav-speed"
          onClick={pick('speed')}
        >
          网络测速
          <ChevronRight />
        </button>
        <button
          type="button"
          className="cn-plain net-secondary"
          data-testid="nav-connections"
          onClick={pick('connections')}
        >
          进程连接
        </button>
      </div>
      <div className="net-actions quick-network">
        <button className="cn-plain" type="button" data-testid="nav-dns" onClick={pick('dns')}>
          <Globe />
          DNS 查询
        </button>
        <button
          className="cn-plain"
          type="button"
          data-testid="nav-history"
          onClick={pick('history')}
        >
          <History />
          历史与对比
        </button>
      </div>
    </Hub>
  );
}
