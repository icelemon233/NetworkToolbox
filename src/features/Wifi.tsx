import { useState } from 'react';
import { RefreshCw, Router, Radio, Search } from 'lucide-react';
import { wirelessView, isWireless, sameInterface } from '../shared/wireless';
import { bridge, isFixtureQa } from '../shared/bridge';
import { useApp, useAction, useJob } from '../shared/context';
import { row, list, number, text, date } from '../shared/models';
import {
  Select,
  PageHeader,
  Card,
  Button,
  Metric,
  Tabs,
  tabLabelId,
  Table,
  Notice,
  ErrorNotice,
  Empty,
  Badge,
  JobControl,
} from '../shared/ui';
import { ChannelChart, LineChart, channelInRange } from '../shared/charts';
export function WifiPage() {
  const app = useApp(),
    action = useAction(),
    monitor = useJob('wifi');
  const [chosenBand, setBand] = useState(''),
    [query, setQuery] = useState(''),
    [sort, setSort] = useState('signal');
  const scan = app.wifi;
  const {
    wireless,
    networks: visible,
    current: own,
    candidate: best,
  } = wirelessView(app.overview, scan, app.adapterId);
  const bands = ['2.4 GHz', '5 GHz', '6 GHz'];
  const initialBand = own?.band ?? visible[0]?.band;
  const band = chosenBand || (initialBand && bands.includes(initialBand) ? initialBand : '5 GHz');
  const bandNetworks = visible.filter((n) => n.band === band);
  const networks = bandNetworks
    .filter((n) => (n.ssid + ' ' + n.bssid).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (sort === 'channel' ? a.channel - b.channel : b.rssi - a.rssi));
  const noMatches = query.trim() !== '' && bandNetworks.length > 0 && !networks.length;
  const ranges = [
    { min: 5170, max: 5330, title: '5 GHz · 36–64' },
    { min: 5490, max: 5730, title: '5 GHz · 100–144' },
    { min: 5735, max: 5835, title: '5 GHz · 149–165' },
  ].filter((range) => networks.some((n) => channelInRange(n, range.min, range.max)));

  if (!wireless && app.overview) {
    const overview = app.overview;
    const radios = overview.adapters.filter((item) => isWireless(item, overview));
    const radio = radios.find((item) => item.status === 'Up') ?? radios[0];
    return (
      <Empty
        title={radio ? '当前适配器不支持无线信道' : '未检测到无线适配器'}
        description={overview.wifiError ?? ''}
        action={
          radio ? (
            <Button
              onClick={(event) => {
                event.currentTarget.closest('main')?.focus({ preventScroll: true });
                app.setAdapterId(radio.id);
              }}
            >
              切换到 {radio.name}
            </Button>
          ) : undefined
        }
      />
    );
  }
  const monitored = monitor.samples.map((s) => {
    const n = list(row(s).networks)
      .map(row)
      .find((n) => n.connected && sameInterface(n.interfaceId, app.adapterId));
    return n && typeof n.rssi === 'number' ? n.rssi : null;
  });
  return (
    <>
      <PageHeader
        title="无线信道分析"
        description={
          scan
            ? `${isFixtureQa ? '合成资料' : scan.refreshed ? '最近扫描' : 'Windows 缓存'} · ${date(scan.timestamp)} · ${visible.length} 个可见网络`
            : undefined
        }
        actions={
          <>
            <Button
              busy={action.busy}
              disabled={monitor.job?.state === 'running'}
              onClick={() =>
                void action.run(async () => {
                  const result = await bridge.call<{ jobId: string }>('wifi.monitor', {
                    minutes: 60,
                  });
                  monitor.setId(result.jobId);
                  return result;
                })
              }
            >
              <Radio size={15} />
              持续观察
            </Button>
            <Button variant="primary" busy={app.scanning} onClick={() => void app.scan()}>
              <RefreshCw size={15} />
              刷新扫描
            </Button>
          </>
        }
      />
      {own && (
        <div className="metrics-grid wifi-readings">
          <Metric
            label="当前信道"
            value={own?.channel ?? '—'}
            detail={own?.band ?? '等待无线数据'}
            accent
          />
          <Metric
            label="广播频宽"
            value={own?.width ?? '—'}
            unit="MHz"
            detail={own.width === null ? '未报告' : undefined}
          />
          <Metric
            label="当前信号"
            value={own?.rssi ?? '—'}
            unit="dBm"
            detail={own.ssid || '隐藏网络'}
          />
          <Metric
            label="接入点报告占用"
            value={own?.utilization ?? '—'}
            unit="%"
            detail={
              own?.stations !== null && own?.stations !== undefined
                ? `${own.stations} 个连接终端`
                : undefined
            }
          />
        </div>
      )}
      <Card
        className="wifi-chart-card"
        title="信道与频宽分布"
        caption={networks.length ? '频宽示意，未报告频宽时仅标注位置。' : undefined}
        actions={
          <Tabs
            label="无线频段"
            panelId="wifi-panel"
            items={bands.map((v) => ({ id: v, label: v }))}
            value={band}
            onChange={setBand}
          />
        }
      >
        <div role="tabpanel" id="wifi-panel" aria-labelledby={tabLabelId('wifi-panel', band)}>
          {!networks.length ? (
            <Empty
              title={
                noMatches
                  ? '没有匹配的接入点'
                  : app.scanning
                    ? '正在读取无线数据'
                    : !scan
                      ? '暂未读取无线数据'
                      : `暂无 ${band} 记录`
              }
              description={
                noMatches
                  ? '请更换网络名称或 BSSID。'
                  : app.overview?.wifiError ||
                    (scan?.notes ?? []).join(' ') ||
                    (band === '6 GHz' ? '可见范围受网卡、驱动和地区支持情况影响。' : '')
              }
              action={
                noMatches ? <Button onClick={() => setQuery('')}>清除筛选</Button> : undefined
              }
            />
          ) : band === '2.4 GHz' ? (
            <ChannelChart networks={networks} min={2400} max={2490} title="2.4 GHz · 信道 1–13" />
          ) : band === '5 GHz' ? (
            <div className="spectrum-groups">
              {ranges.map((range) => (
                <ChannelChart key={range.min} networks={networks} {...range} />
              ))}
              {!ranges.length && <Notice>当前频率不在图表范围内，请查看下方记录。</Notice>}
            </div>
          ) : (
            <Notice>
              已读取到 6 GHz 热点。当前版本保留热点表中的
              {isFixtureQa ? '示例频率' : '实测频率'}；缺少可解析广播频宽时不绘制假定范围。
            </Notice>
          )}
        </div>
      </Card>
      {scan?.refreshed && !query.trim() && best && band === '5 GHz' && (
        <div className="recommendation">
          <span className="recommendation-icon">
            <Radio size={21} />
          </span>
          <div>
            <strong>
              {best.channel === own?.channel && best.width === own.width
                ? '当前信道可保持'
                : `可对比试用：信道 ${best.channel} + ${best.width} MHz`}
            </strong>
            <p>
              {best.reason}。重叠风险评分 {best.risk}
              ，数值越低表示扫描到的重叠信号更弱；需切换后复测。
            </p>
          </div>
          <Button onClick={() => app.go('router')}>
            <Router size={15} />
            路由器设置
          </Button>
        </div>
      )}
      {(bandNetworks.length > 0 || !!query) && (
        <Card
          className="wifi-table"
          title={`附近接入点 · ${networks.length}`}
          actions={
            <div className="inline-controls">
              <label className="search-input">
                <Search size={14} />
                <input
                  aria-label="筛选无线网络"
                  placeholder="名称或 BSSID"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <Select
                aria-label="无线网络排序"
                value={sort}
                onValueChange={(selectedValue) => setSort(selectedValue)}
              >
                <option value="signal">按信号强度</option>
                <option value="channel">按信道</option>
              </Select>
            </div>
          }
        >
          <Table
            rows={networks as unknown[]}
            rowKey="bssid"
            columns={[
              {
                title: '网络名称',
                key: 'ssid',
                className: 'table-name',
                render: (v, r) => (
                  <span className="network-name">
                    {text(v, '隐藏网络')}
                    {r.connected === true && <Badge tone="good">当前</Badge>}
                  </span>
                ),
              },
              { title: '信道', key: 'channel' },
              {
                title: '频宽',
                key: 'width',
                className: 'table-unit',
                render: (v) => (v == null ? '未知' : `${text(v)} MHz`),
              },
              {
                title: '信号',
                key: 'rssi',
                render: (v) => (
                  <span className="signal-value">
                    <i
                      style={{ width: `${Math.max(5, Math.min(100, (number(v) + 100) * 1.25))}%` }}
                    />
                    {text(v)} dBm
                  </span>
                ),
              },
              {
                title: 'AP 占用',
                key: 'utilization',
                render: (v) => (v === null ? '未报告' : `${text(v)}%`),
              },
              {
                title: '协议 / 安全',
                key: 'protocol',
                render: (v, r) => (
                  <span>
                    <span className="table-token-value">{text(v)}</span>
                    <small className="cell-sub">{text(r.security)}</small>
                  </span>
                ),
              },
              { title: 'BSSID', key: 'bssid', className: 'mono table-token' },
            ]}
          />
        </Card>
      )}
      {monitor.job && (
        <Card title="当前连接的信号变化" caption="每 15 秒采样；延迟测试期间暂停主动扫描。">
          <JobControl job={monitor.job} />
          <LineChart
            domain={[-100, -20]}
            unit="dBm"
            label="Wi-Fi 信号时间线"
            series={[{ name: '当前连接 RSSI', color: 'var(--accent)', values: monitored }]}
          />
        </Card>
      )}
      <Notice>多个 BSSID 可能来自同一设备。信道重叠只表示潜在干扰，不代表实测噪声。</Notice>
      <ErrorNotice error={action.error} />
    </>
  );
}
