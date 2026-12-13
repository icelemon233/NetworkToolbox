import { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Wifi,
  Activity,
  Search,
  Gauge,
  Network,
  ArrowLeftRight,
  Settings2,
  Router,
  ScanLine,
  Wrench,
  History,
  ListTodo,
  Settings,
  ArrowDownToLine,
  X,
} from 'lucide-react';
import { useApp } from './shared/context';
import { bridge, isPreview, isDesktop, isUiQa, isFixtureQa } from './shared/bridge';
import { BackHome } from './cinna/Hub';
import { NetworkHome } from './features/NetworkHome';
import { useModalDialog } from './shared/dialog';
import { Select, ErrorNotice } from './shared/ui';
import { row } from './shared/models';
import { markPointerInput } from './shared/input-modality';
import { findTools, type ToolIntent } from './shared/toolSearch';
import { productName } from './shared/product';
import appIcon from '../assets/icon.png';
import compactIcon from '../assets/tray.png';
import nightIcon from '../assets/tray-dark.png';
import nightDisplay from '../assets/icon-dark.png';
import { OverviewPage } from './features/Overview';
import { WifiPage } from './features/Wifi';
import { DiagnosticsPage, DnsPage } from './features/Diagnostics';
import { SpeedPage } from './features/Speed';
import { LanPage, ConnectionsPage } from './features/LocalNetwork';
import { ConfigurationPage } from './features/Configuration';
import { RouterPage } from './features/Router';
import { CapturePage } from './features/Capture';
import { ToolsPage } from './features/Tools';
import { HistoryPage, TasksPage, SettingsPage } from './features/History';
const groups = [
  {
    label: '连接与检测',
    items: [
      { id: 'connection', label: '网络详情', icon: LayoutDashboard },
      { id: 'wifi', label: '无线信道', icon: Wifi },
      { id: 'diagnostics', label: '连通性诊断', icon: Activity },
      { id: 'dns', label: 'DNS 查询', icon: Search },
      { id: 'speed', label: '网络测速', icon: Gauge },
      { id: 'lan', label: '局域网设备', icon: Network },
      { id: 'connections', label: '进程连接', icon: ArrowLeftRight },
    ],
  },
  {
    label: '配置与工具',
    items: [
      { id: 'config', label: '本机网络配置', icon: Settings2 },
      { id: 'router', label: '小米路由器', icon: Router },
      { id: 'capture', label: '数据包捕获', icon: ScanLine },
      { id: 'tools', label: '常用工具', icon: Wrench },
    ],
  },
  {
    label: '记录',
    items: [
      { id: 'history', label: '历史与对比', icon: History },
      { id: 'tasks', label: '后台任务', icon: ListTodo },
    ],
  },
];
const pages: Record<string, (props: { intent?: ToolIntent }) => React.JSX.Element> = {
  overview: NetworkHome,
  connection: OverviewPage,
  wifi: WifiPage,
  diagnostics: DiagnosticsPage,
  dns: DnsPage,
  speed: SpeedPage,
  lan: LanPage,
  connections: ConnectionsPage,
  config: ConfigurationPage,
  router: RouterPage,
  capture: CapturePage,
  tools: ToolsPage,
  history: HistoryPage,
  tasks: TasksPage,
  settings: SettingsPage,
};
export default function App() {
  const app = useApp();
  const [maximized, setMaximized] = useState(false);
  const [caption, setCaption] = useState({ hovered: 0, pressed: 0 });
  useEffect(
    () =>
      bridge.onEvent((event) => {
        const data = row(event.data);
        if (
          event.name === 'window-pointer' ||
          (event.name === 'window-caption' && Number(data.pressed) !== 0)
        )
          markPointerInput();
        if (event.name === 'window-state') setMaximized(data.maximized === true);
        if (event.name === 'window-caption')
          setCaption({ hovered: Number(data.hovered), pressed: Number(data.pressed) });
      }),
    [],
  );
  const [search, setSearch] = useState(''),
    [searchOpen, setSearchOpen] = useState(false);
  const searchDialog = useModalDialog(searchOpen);
  const isHome = app.page === 'overview';
  const results = useRef<HTMLDivElement>(null);
  function closeSearch() {
    setSearchOpen(false);
    setSearch('');
  }
  const [intent, setIntent] = useState<ToolIntent>();
  const origin = useRef<string | null>(null);
  const previousPage = useRef(app.page);
  function openPage(tool: ToolIntent) {
    if (isHome) origin.current = 'tool-menu';
    setIntent({ id: tool.id, section: tool.section });
    app.go(tool.id);
    closeSearch();
  }
  const activeJobs = app.jobs.filter((j) => j.state === 'running').length;
  const Page = pages[app.page] ?? OverviewPage;
  const shortcuts = [
    ...groups.flatMap((g) => g.items),
    { id: 'settings', label: '设置', icon: Settings },
  ];
  const all = findTools(shortcuts, search);
  const pageTitle = shortcuts.find((item) => item.id === app.page)?.label ?? '网络总览';
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (
        event.key === 'Escape' &&
        !isHome &&
        !searchOpen &&
        !document.querySelector('dialog[open],[role=dialog],[role=listbox]') &&
        !(
          event.target instanceof Element &&
          event.target.closest('input,textarea,[contenteditable]')
        )
      ) {
        app.go('overview');
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [app, isHome, searchOpen]);
  useEffect(() => {
    const changed = previousPage.current !== app.page;
    previousPage.current = app.page;
    if (!changed && (!intent || intent.id !== app.page)) return;
    if (intent && intent.id !== app.page) setIntent(undefined);
    const region = document.querySelector('main');
    if (!region) return;
    region.scrollTop = 0;
    const target =
      isHome && origin.current
        ? document.querySelector<HTMLElement>('[data-testid="' + CSS.escape(origin.current) + '"]')
        : null;
    const tool =
      app.page === 'tools' && intent?.section
        ? document.getElementById('utility-' + intent.section)
        : null;
    (tool ?? target ?? region).focus({ preventScroll: true });
    tool?.scrollIntoView({ block: 'nearest' });
    if (isHome) origin.current = null;
  }, [app.page, isHome, intent]);
  return (
    <div
      className="app-shell cn-suite"
      onClickCapture={(event) => {
        if (!isHome || !(event.target instanceof Element)) return;
        const source = event.target.closest('button[data-testid]')?.getAttribute('data-testid');
        if (source) origin.current = source;
      }}
    >
      <header className="window-titlebar">
        <div className="titlebar-brand">
          {!isHome && <BackHome onClick={() => app.go('overview')} />}

          <img
            className="brand-day"
            src={compactIcon}
            srcSet={compactIcon + ' 1x, ' + appIcon + ' 2x'}
            alt=""
          />
          <img
            className="brand-night"
            src={nightIcon}
            srcSet={nightIcon + ' 1x, ' + nightDisplay + ' 2x'}
            alt=""
          />
          <span>{productName}</span>
        </div>
        <nav className="net-head" aria-label="常用入口">
          {isUiQa && <span className="business-status">界面验收 · 检测已停用</span>}
          {isFixtureQa && <span className="business-status">界面验收 · 合成资料</span>}
          <button
            className="cn-plain"
            type="button"
            data-testid="tool-menu"
            title="查找工具（Ctrl + K）"
            onClick={() => setSearchOpen(true)}
          >
            <Search aria-hidden="true" />
            全部工具<small>Ctrl K</small>
          </button>
          {app.page !== 'tasks' && (
            <button
              type="button"
              className="cn-plain tasks-entry"
              data-testid="nav-tasks"
              onClick={() => app.go('tasks')}
            >
              <ListTodo aria-hidden="true" />
              任务{activeJobs > 0 && <strong>{activeJobs}</strong>}
            </button>
          )}
          {isDesktop && (
            <button
              type="button"
              className="cn-plain tray-entry"
              aria-label="进入托盘"
              title="进入托盘"
              onClick={() => void bridge.window('tray')}
            >
              <ArrowDownToLine aria-hidden="true" />
            </button>
          )}
          {app.page !== 'settings' && (
            <button
              className="cn-plain"
              data-testid="nav-settings"
              type="button"
              onClick={() => app.go('settings')}
            >
              <Settings aria-hidden="true" />
              设置
            </button>
          )}
        </nav>
        <div className="caption-controls">
          {(
            [
              ['minimize', 8, '最小化'],
              ['maximize', 9, maximized ? '还原' : '最大化'],
              ['close', 20, '关闭'],
            ] as const
          ).map(([action, hit, label]) => (
            <button
              key={action}
              className={`caption-control ${action === 'close' ? 'caption-close' : ''} ${caption.hovered === hit ? 'caption-hover' : ''} ${caption.pressed === hit && caption.hovered === hit ? 'caption-pressed' : ''}`}
              type="button"
              aria-label={label}
              title={label}
              disabled={!isDesktop}
              onClick={() => void bridge.window(action)}
            >
              <span
                className={`caption-glyph glyph-${action === 'maximize' && maximized ? 'restore' : action}`}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </header>
      <div className="app-body">
        <div className="workspace">
          {!isHome && (
            <header className="topbar">
              <div className="topbar-left">
                <h1>{pageTitle}</h1>
              </div>
              {app.page !== 'settings' && app.page !== 'tasks' && app.page !== 'history' && (
                <div className="topbar-right">
                  {app.overview && (
                    <div className="adapter-picker">
                      <span
                        className={`status-dot business-status-dot ${app.overview.adapters.find((a) => a.id === app.adapterId)?.status === 'Up' ? '' : 'off'}`}
                      />
                      <Select
                        aria-label="当前网络适配器"
                        value={app.adapterId}
                        onValueChange={(selectedValue) => app.setAdapterId(selectedValue)}
                      >
                        {!app.overview.adapters.length && <option value="">没有可用适配器</option>}
                        {app.overview.adapters.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                            {a.status === 'Up' ? ' · 已连接' : ''}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                </div>
              )}
            </header>
          )}
          <main
            tabIndex={-1}
            aria-label={pageTitle}
            className={
              isHome
                ? 'net-home'
                : 'main-scroll' + (app.page === 'settings' ? ' settings-scroll' : '')
            }
          >
            <div className={isHome ? 'network-home-shell' : 'page-content'}>
              {isPreview && (
                <div className="preview-note">
                  Windows 真实数据预览 · 配置修改与文件导出请在桌面应用中操作
                </div>
              )}
              <ErrorNotice error={app.error || app.overviewError} />
              <Page intent={intent?.id === app.page ? intent : undefined} />
            </div>
          </main>
        </div>
      </div>
      {searchOpen && (
        <dialog
          ref={searchDialog}
          className="search-backdrop"
          aria-label="查找工具"
          onCancel={closeSearch}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeSearch();
          }}
        >
          <div className="command-dialog">
            <div className="command-input">
              <Search size={19} />
              <input
                aria-label="工具名称"
                placeholder="查找网络工具…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && all[0]) {
                    e.preventDefault();
                    openPage(all[0]);
                  }
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    const buttons = results.current?.querySelectorAll('button');
                    buttons?.[e.key === 'ArrowDown' ? 0 : buttons.length - 1]?.focus();
                  }
                }}
              />
              <kbd>Esc</kbd>
              <button className="icon-button" aria-label="关闭工具搜索" onClick={closeSearch}>
                <X size={18} />
              </button>
            </div>
            <div
              className="command-results"
              ref={results}
              onKeyDown={(e) => {
                if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
                e.preventDefault();
                const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
                const index = buttons.indexOf(e.target as HTMLButtonElement);
                if (e.key === 'ArrowUp' && index === 0) {
                  searchDialog.current?.querySelector('input')?.focus();
                  return;
                }
                const next =
                  e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? buttons.length - 1
                      : (index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) %
                        buttons.length;
                buttons[next]?.focus();
              }}
            >
              {all.map((i) => {
                const route = shortcuts.find((item) => item.id === i.id);
                if (!route) return null;
                return (
                  <button key={i.id + '/' + (i.section ?? '')} onClick={() => openPage(i)}>
                    <route.icon aria-hidden="true" size={18} />
                    <span>{i.label}</span>
                  </button>
                );
              })}
              {!all.length && <p>没有匹配的工具</p>}
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
