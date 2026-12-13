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
function LinkArt({
  wifi,
  quality,
  connected,
  speed,
}: {
  wifi: boolean;
  quality: number | null;
  connected: boolean;
  speed: number | null;
}) {
  const level = quality == null ? null : quality < 20 ? 1 : quality < 50 ? 2 : quality < 80 ? 3 : 4;
  return (
    <div className="radio-art" data-live={connected}>
      <div className="radio-glow" />
      <svg
        className="air"
        viewBox="0 0 442 390"
        aria-hidden="true"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <defs>
          <linearGradient id="wave" x1="0" y1="0" x2="1" y2=".3">
            <stop stopColor="var(--wave-lo)" />
            <stop offset=".5" stopColor="var(--wave-hi)" />
            <stop offset="1" stopColor="var(--wave-lo)" />
          </linearGradient>
          <linearGradient id="rim" x1="0" y1="0" x2=".2" y2="1">
            <stop stopColor="white" stopOpacity=".84" />
            <stop offset="1" stopColor="white" stopOpacity=".16" />
          </linearGradient>
        </defs>
        {wifi ? (
          ['M51 136 Q221 -29 391 136', 'M105 196Q221 79 337 196', 'M159 253Q221 192 283 253'].map(
            (d, i) => (
              <g key={d} opacity={level === null || level >= 4 - i ? 1 : 0.24}>
                <path
                  d={d}
                  stroke="var(--wave-depth)"
                  transform="translate(0 6)"
                  strokeWidth="46"
                />
                <path d={d} stroke="url(#wave)" strokeWidth="46" />
                <path
                  d={d}
                  stroke="url(#rim)"
                  transform="translate(0 -9)"
                  strokeWidth="24"
                  opacity=".44"
                />
              </g>
            ),
          )
        ) : (
          <g>
            <path
              d="M221 100V208H99V260M221 208H343V260"
              stroke="var(--wave-depth)"
              transform="translate(0 7)"
              strokeWidth="27"
            />
            <path d="M221 100V208H99V260M221 208H343V260" stroke="url(#wave)" strokeWidth="27" />
            {[
              [221, 105],
              [99, 258],
              [343, 258],
            ].map(([x, y]) => (
              <g key={x} transform={'translate(' + x + ' ' + y + ')'}>
                <rect x="-50" y="-48" width="100" height="89" rx="22" fill="var(--wave-depth)" />
                <rect
                  x="-50"
                  y="-54"
                  width="100"
                  height="89"
                  rx="22"
                  fill="url(#wave)"
                  stroke="url(#rim)"
                  strokeWidth="2"
                />
                <path d="M-24 5V-19H-11V-29H11V-19H24V5Z" fill="var(--cn-paper)" />
              </g>
            ))}
          </g>
        )}
        {wifi && <circle cx="221" cy="298" r="24" fill="url(#wave)" />}
      </svg>
      <div className="radio-base">
        <div>
          <i />
          <i />
          <i />
          <span />
        </div>
      </div>
      <div className="radio-stat">
        {!connected ? (
          '未连接'
        ) : wifi ? (
          quality == null ? (
            '暂无信号读数'
          ) : (
            <>
              信号质量 <strong>{Math.round(quality)}%</strong>
            </>
          )
        ) : speed == null || speed <= 0 ? (
          '有线连接'
        ) : (
          <>
            链路速率 <strong>{speed.toLocaleString('zh-CN')}</strong> Mbps
          </>
        )}
      </div>
    </div>
  );
}
export function NetworkHome() {
  const app = useApp();
  const o = app.overview;
  const { adapter: a, connection: c, wireless, current } = wirelessView(o, app.wifi, app.adapterId);
  const up = Boolean(a?.status === 'Up' && !app.overviewError);
  const rate = up ? app.rates.at(-1) : undefined;
  const [down, unit] = rateText(rate?.down),
    [send, sunit] = rateText(rate?.up);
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
          onClick={() => void app.refresh()}
        >
          <RotateCw aria-hidden="true" />
        </button>
      </div>
      <h1>
        <ArrowDown aria-hidden="true" />
        实时下载
      </h1>
      <div className="cn-value">
        {down}
        <small>{unit}</small>
      </div>
      <div className="uplink">
        <ArrowUp size={18} />
        上传{' '}
        <b>
          {send} {sunit}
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
