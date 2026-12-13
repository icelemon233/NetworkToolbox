import { FeedbackSwitch } from '../cinna/FeedbackSwitch';
import { useEffect, useState } from 'react';
import { RefreshCw, GitCompareArrows, Trash2, FileText, Monitor, Sun, Moon } from 'lucide-react';
import { bridge, isDesktop, isUiQa } from '../shared/bridge';
import { productName, productVersion, developer } from '../shared/product';
import { useAction, useApp } from '../shared/context';
import { row, list, text, date, type Job } from '../shared/models';
import { ComparisonResult, HistoryRecordDialog } from './HistoryRecords';
import { useModalDialog } from '../shared/dialog';
import {
  Select,
  PageHeader,
  Card,
  Button,
  Field,
  Notice,
  ErrorNotice,
  Empty,
  Table,
  RawData,
  ExportButton,
  JobControl,
  KeyValues,
} from '../shared/ui';
const typeNames: Record<string, string> = {
  dns: 'DNS 查询',
  web: 'HTTP / TLS',
  ports: '端口检测',
  wifi: '无线扫描',
  ping: 'Ping',
  trace: '路由追踪',
  speed: '外网测速',
  'lan-speed': '局域网测速',
  discovery: '设备发现',
  snapshot: '网络快照',
  configuration: '本机配置',
  router: '路由器配置',
  capture: '数据包捕获',
  traffic: '进程流量',
};
export function HistoryPage() {
  const action = useAction();
  const [detail, setDetail] = useState('');
  const [pair, setPair] = useState<[string, string] | null>(null);
  const [remove, setRemove] = useState('');
  const confirmation = useModalDialog(!!remove);
  const [type, setType] = useState('all'),
    [a, setA] = useState(''),
    [b, setB] = useState('');
  const load = () => {
    setPair(null);
    return action.run(() => bridge.call('history.list'));
  };
  useEffect(() => {
    void load();
  }, []);
  const all = list(action.data).map(row),
    rows = all.filter((r) => type === 'all' || r.type === type);
  const validPair =
    !!a && !!b && a !== b && all.some((r) => r.id === a) && all.some((r) => r.id === b);
  const options = all.map((r) => (
    <option key={text(r.id)} value={text(r.id)}>
      {text(r.title)} · {date(r.createdAt)}
    </option>
  ));
  return (
    <>
      <PageHeader
        title="历史与对比"
        description="本地保存检测快照和修改记录，比较调整前后的实际变化。"
        actions={
          <Button busy={action.busy} onClick={() => void load()}>
            <RefreshCw size={15} />
            刷新记录
          </Button>
        }
      />
      {all.length >= 2 && (
        <Card
          title="对比记录"
          className="comparison-panel"
          caption="按网卡和 BSSID 匹配，忽略时间与累计流量。"
        >
          <form
            className="toolbar"
            onSubmit={(e) => {
              e.preventDefault();
              if (validPair) setPair([a, b]);
            }}
          >
            <Field label="调整前" className="grow">
              <Select
                required
                value={a}
                onValueChange={(selectedValue) => {
                  setPair(null);
                  setA(selectedValue);
                }}
              >
                <option value="">选择记录</option>
                {options}
              </Select>
            </Field>
            <Field label="调整后" className="grow">
              <Select
                required
                value={b}
                onValueChange={(selectedValue) => {
                  setPair(null);
                  setB(selectedValue);
                }}
              >
                <option value="">选择记录</option>
                {options}
              </Select>
            </Field>
            <Button type="submit" variant="primary" disabled={!validPair}>
              <GitCompareArrows size={15} />
              比较变化
            </Button>
          </form>
          {a && a === b && <p className="form-hint">请选择两条不同的记录。</p>}
          {pair && validPair && pair[0] === a && pair[1] === b && (
            <ComparisonResult key={JSON.stringify(pair)} pair={pair} />
          )}
        </Card>
      )}
      <Card
        className="history-records"
        title={`检测与修改记录 · ${rows.length}`}
        actions={
          <Select
            aria-label="历史记录类型"
            value={type}
            onValueChange={(selectedValue) => setType(selectedValue)}
          >
            <option value="all">所有类型</option>
            {[...new Set(all.map((r) => text(r.type)))].map((t) => (
              <option key={t} value={t}>
                {typeNames[t] ?? t}
              </option>
            ))}
          </Select>
        }
      >
        <Table
          rows={rows}
          empty={
            action.busy
              ? '正在读取…'
              : action.error
                ? '记录读取失败'
                : all.length
                  ? '此类型没有记录'
                  : '暂无历史记录'
          }
          rowKey="id"
          columns={[
            { key: 'createdAt', title: '时间', render: date },
            { key: 'type', title: '类型', render: (v) => typeNames[text(v)] ?? text(v) },
            { key: 'title', title: '记录' },
            {
              key: 'id',
              title: '操作',
              render: (v) => (
                <div className="button-row">
                  <Button variant="ghost" onClick={() => setDetail(text(v))}>
                    <FileText size={14} />
                    查看
                  </Button>
                  <ExportButton id={text(v)} />
                  <Button
                    variant="ghost"
                    aria-label="删除此条历史记录"
                    busy={action.busy}
                    onClick={() => setRemove(text(v))}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              ),
            },
          ]}
        />
        {!remove && <ErrorNotice error={action.error} />}
      </Card>
      {detail && <HistoryRecordDialog id={detail} onClose={() => setDetail('')} />}
      {remove && (
        <dialog
          ref={confirmation}
          className="plan-dialog history-remove"
          aria-labelledby="confirm-delete"
          onCancel={(event) => {
            event.preventDefault();
            if (!action.busy) setRemove('');
          }}
        >
          <h2 id="confirm-delete">删除这条历史记录？</h2>
          <p>
            {text(all.find((record) => record.id === remove)?.title)} ·{' '}
            {date(all.find((record) => record.id === remove)?.createdAt)}
          </p>
          <ErrorNotice error={action.error} />
          <div className="dialog-actions">
            <Button disabled={action.busy} onClick={() => setRemove('')}>
              取消
            </Button>
            <Button
              variant="danger"
              busy={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await bridge.call('history.delete', { id: remove });
                  setRemove('');
                  if (remove === a) setA('');
                  if (remove === b) setB('');
                  setPair(null);
                  return bridge.call('history.list');
                }, '历史记录已删除')
              }
            >
              删除记录
            </Button>
          </div>
        </dialog>
      )}
      <Notice>最多保留 500 条检测记录。导出报告会移除凭据字段，仍可能含网络名称和设备地址。</Notice>
    </>
  );
}
export function TasksPage() {
  const app = useApp();
  const running = app.jobs.filter((j) => j.state === 'running');
  return (
    <>
      <div className="tasks-summary">
        <span className={`status-dot ${running.length ? 'pulse' : 'off'}`} />
        <strong>{running.length}</strong> 个正在运行的任务
        <span className="muted">· 同时最多 8 个</span>
      </div>
      {app.jobs.length ? (
        app.jobs.map((job) => (
          <Card key={job.id}>
            <JobControl job={job} />
            {job.state === 'running' && (
              <progress
                className="task-progress"
                value={job.progress > 0 && job.progress <= 100 ? job.progress : undefined}
                max={100}
                aria-label={`${job.title}进度`}
              />
            )}
            <div className="task-meta">
              {job.state === 'running' && <span>开始于 {date(job.startedAt)}</span>}
              <span>
                {Math.max(
                  (job as Job & { sampleCount?: number }).sampleCount ?? 0,
                  app.samples[job.id]?.length ?? 0,
                )}{' '}
                个样本
              </span>
              {job.state === 'running' && job.progress > 0 && job.progress <= 100 && (
                <span>{job.progress}%</span>
              )}
            </div>
            {job.state !== 'running' && <RawData data={job.result} />}
          </Card>
        ))
      ) : (
        <Empty
          title="还没有后台任务"
          description="从无线监测、连续 Ping、路由追踪或测速工具开始。"
        />
      )}
      <Notice>主动无线扫描与延迟测试协调运行。手动停止的任务会保存已收集的部分结果。</Notice>
    </>
  );
}
export function SettingsPage() {
  const app = useApp(),
    action = useAction(),
    windowAction = useAction();
  useEffect(() => {
    void action.run(() => bridge.call('meta'));
  }, []);
  const meta = row(action.data);
  return (
    <>
      {action.error && (
        <Notice tone="error">
          {action.error}{' '}
          <Button busy={action.busy} onClick={() => void action.run(() => bridge.call('meta'))}>
            重新读取
          </Button>
        </Notice>
      )}
      <div className="settings-sections">
        <Card title="外观" className="settings-section">
          <div className="settings-body">
            <Field label="主题">
              <Select
                optionIcon={(value) => {
                  const Icon = value === 'system' ? Monitor : value === 'light' ? Sun : Moon;
                  return <Icon size={18} strokeWidth={1.65} />;
                }}
                value={app.theme}
                onValueChange={(selectedValue) => {
                  if (
                    selectedValue === 'light' ||
                    selectedValue === 'dark' ||
                    selectedValue === 'system'
                  )
                    app.setTheme(selectedValue);
                }}
              >
                <option value="system">跟随系统</option>
                <option value="light">浅色</option>
                <option value="dark">深色</option>
              </Select>
            </Field>
            <div className="network-feedback">
              <span>交互音效</span>
              <FeedbackSwitch />
            </div>
          </div>
        </Card>
        <Card title="窗口与退出" className="settings-section">
          <div className="settings-body">
            <Field
              label="关闭窗口时"
              hint={
                app.closeBehavior === 'quit'
                  ? '退出会等待后台任务和本机服务完成收尾。'
                  : '后台检测会继续，可从托盘图标重新打开或退出。'
              }
            >
              <Select
                value={app.closeBehavior ?? 'tray'}
                disabled={!isDesktop || app.closeBehavior === null || windowAction.busy}
                onValueChange={(value) => {
                  if (value === 'tray' || value === 'quit')
                    void windowAction.run(() => app.setCloseBehavior(value));
                }}
              >
                <option value="tray">进入托盘</option>
                <option value="quit">退出应用</option>
              </Select>
            </Field>

            <KeyValues
              items={[
                ['外网检测', '由你手动开始'],
                ['后台通知', '任务完成或失败时提醒'],
              ]}
            />
            <div className="button-row">
              <Button
                disabled={!isDesktop || windowAction.busy}
                onClick={() => void windowAction.run(() => bridge.window('minimize'))}
              >
                最小化
              </Button>
              <Button
                disabled={!isDesktop || windowAction.busy}
                onClick={() => void windowAction.run(() => bridge.window('tray'))}
              >
                进入托盘
              </Button>
              <Button
                disabled={!isDesktop || windowAction.busy}
                variant="ghost"
                onClick={() => void windowAction.run(() => bridge.window('quit'))}
              >
                退出应用
              </Button>
            </div>
            <ErrorNotice error={windowAction.error} />
            {!isDesktop && <p className="form-hint">窗口偏好与操作仅在 Windows 桌面应用中可用。</p>}
          </div>
        </Card>
        <Card title="本地数据" className="settings-section">
          <div className="settings-body">
            <KeyValues
              items={[
                ['保存位置', text(meta.dataDirectory, action.busy ? '正在读取…' : '未读取')],
                ['历史记录上限', '500 条'],
                ['路由器凭据', '可选择由 Windows 当前用户保护'],
                ['遥测与云同步', '未启用'],
              ]}
            />
          </div>
        </Card>
        <Card title="关于" className="settings-section">
          <div className="settings-body">
            <p>
              {productName} {productVersion}
            </p>
            <p className="about-developer">开发者 {developer}</p>
            <KeyValues
              items={[
                ['支持系统', 'Windows 11 x64'],
                ['首个路由器适配', '小米 AX3000T · RD03 · CN · 1.0.84'],
                [
                  'Packet Monitor',
                  typeof meta.captureAvailable === 'boolean'
                    ? meta.captureAvailable
                      ? '系统已提供'
                      : '当前系统不可用'
                    : action.busy
                      ? '正在读取…'
                      : '未读取',
                ],
              ]}
            />
            <Button
              disabled={isUiQa}
              onClick={() =>
                void windowAction.run(() => bridge.openExternal('ms-settings:privacy-location'))
              }
            >
              打开 Windows 位置权限设置
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
