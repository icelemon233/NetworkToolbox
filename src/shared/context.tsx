import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
  type ReactNode,
} from 'react';
import { bridge, isUiQa, isDesktop } from './bridge';
import { activeFormDraft } from './maintenance';
import {
  counterSample,
  transferRate,
  mergeInitialJobs,
  validOverview,
  validScan,
  type Counters,
} from './telemetry';
import { row, text, type Overview, type WifiScan, type Job } from './models';
import { readTheme, savePreference, type Theme, type CloseBehavior } from './preferences';
interface AppState {
  overview: Overview | null;
  wifi: WifiScan | null;
  refresh: () => Promise<void>;
  scan: () => Promise<void>;
  scanning: boolean;
  error: string;
  overviewError: string;
  setError: (e: string) => void;
  jobs: Job[];
  samples: Record<string, unknown[]>;
  notify: (s: string) => void;
  page: string;
  go: (p: string) => void;
  adapterId: string;
  setAdapterId: (id: string) => void;
  rates: { time: number; down: number; up: number }[];
  theme: Theme;
  setTheme: (s: Theme) => void;
  closeBehavior: CloseBehavior | null;
  setCloseBehavior: (s: CloseBehavior) => Promise<void>;
}
const Context = createContext<AppState | null>(null);
export function AppProvider({ children }: { children: ReactNode }) {
  const [overview, setOverview] = useState<Overview | null>(null),
    [wifi, setWifi] = useState<WifiScan | null>(null),
    [scanning, setScanning] = useState(false),
    [error, setError] = useState(''),
    [overviewError, setOverviewError] = useState(''),
    [jobs, setJobs] = useState<Job[]>([]),
    [samples, setSamples] = useState<Record<string, unknown[]>>({}),
    [toast, setToast] = useState(''),
    [page, setPage] = useState(isUiQa ? 'settings' : 'overview'),
    [adapterId, setAdapterId] = useState(''),
    [rates, setRates] = useState<{ time: number; down: number; up: number }[]>([]),
    [theme, setTheme] = useState<Theme>(readTheme),
    [preferencesReady, setPreferencesReady] = useState(!isDesktop),
    [closeBehavior, setCloseBehaviorState] = useState<CloseBehavior | null>(null);
  const selected = useRef(adapterId);
  selected.current = adapterId;
  const previous = useRef<Counters | null>(null);
  const reading = useRef<Promise<void> | null>(null);
  const scanningNow = useRef<Promise<void> | null>(null);
  const wifiGeneration = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    if (previous.current?.id !== adapterId) previous.current = null;
    setRates([]);
  }, [adapterId]);
  const notify = useCallback((message: string) => setToast(message), []);
  const refresh = useCallback(() => {
    if (reading.current) return reading.current;
    const task = (async () => {
      try {
        const next = await bridge.call<Overview>('overview');
        if (!mounted.current) return;
        if (!validOverview(next)) throw new Error('本机网络数据不完整，请重新读取。');
        setOverview(next);
        setOverviewError('');
        const adapter =
          next.adapters.find((a) => a.id === selected.current) ??
          next.adapters.find((a) => a.status === 'Up' && a.gateways.length > 0) ??
          next.adapters[0];
        if (adapter) {
          if (selected.current !== adapter.id) setAdapterId(adapter.id);
          const sample = counterSample(adapter, Date.now());
          const rate = transferRate(previous.current, sample);
          setRates((history) => (rate ? [...history, rate].slice(-90) : []));
          previous.current = sample;
        } else {
          setAdapterId('');
          setRates([]);
          previous.current = null;
        }
      } catch (e) {
        if (!mounted.current) return;
        setOverviewError(e instanceof Error ? e.message : '读取本机网络失败');
        setRates([]);
        previous.current = null;
      }
    })();
    reading.current = task;
    return task.finally(() => {
      if (reading.current === task) reading.current = null;
    });
  }, []);
  const scan = useCallback(() => {
    if (scanningNow.current) return scanningNow.current;
    const generation = ++wifiGeneration.current;
    setScanning(true);
    setError('');
    const task = (async () => {
      try {
        const result = await bridge.call<WifiScan>('wifi.scan', { refresh: true });
        if (!validScan(result)) throw new Error('无线扫描数据不完整。');
        if (mounted.current && generation === wifiGeneration.current) {
          setWifi(result);
          notify(result.refreshed ? '无线扫描已更新' : '已读取无线缓存');
        }
      } catch (e) {
        if (mounted.current && generation === wifiGeneration.current)
          setError(e instanceof Error ? e.message : '扫描失败');
      } finally {
        if (mounted.current && generation === wifiGeneration.current) setScanning(false);
      }
    })();
    scanningNow.current = task;
    return task.finally(() => {
      if (scanningNow.current === task) scanningNow.current = null;
    });
  }, [notify]);
  useEffect(() => {
    mounted.current = true;
    if (isUiQa)
      return () => {
        mounted.current = false;
      };
    let active = true;
    const off = bridge.onEvent((event) => {
      if (event.name === 'job') {
        const job = event.data as Job;
        setJobs((v) => [job, ...v.filter((j) => j.id !== job.id)]);
        if (job.state === 'failed') notify(job.error ?? '任务未完成');
      } else if (event.name === 'sample') {
        const data = row(event.data),
          id = text(data.jobId, '');
        setSamples((v) => ({ ...v, [id]: [...(v[id] ?? []), data.data].slice(-2000) }));
        setJobs((v) =>
          v.map((j) =>
            j.id === id
              ? { ...j, progress: typeof data.progress === 'number' ? data.progress : j.progress }
              : j,
          ),
        );
      } else if (event.name === 'navigate') setPage(text(row(event.data).page, 'tasks'));
      else if (event.name === 'offline') setError('本机服务已关闭，请重新启动应用');
    });
    void refresh();
    void bridge
      .call<Job[]>('jobs.list')
      .then((items) => {
        if (active && Array.isArray(items)) setJobs((current) => mergeInitialJobs(current, items));
      })
      .catch((error: unknown) => {
        if (active) setError(error instanceof Error ? error.message : '任务列表读取失败');
      });
    const wifiTicket = ++wifiGeneration.current;
    void bridge
      .call<WifiScan>('wifi.scan', { refresh: false })
      .then((result) => {
        if (active && wifiGeneration.current === wifiTicket && validScan(result)) setWifi(result);
      })
      .catch(() => {
        /* The overview reports missing adapter permissions. A cache is optional. */
      });
    const sample = () => {
      if (document.hidden) {
        previous.current = null;
        return;
      }
      void refresh();
    };
    document.addEventListener('visibilitychange', sample);
    const timer = setInterval(sample, 3000);
    return () => {
      active = false;
      mounted.current = false;
      document.removeEventListener('visibilitychange', sample);
      clearInterval(timer);
      off();
    };
  }, [refresh, notify]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!preferencesReady) return;
    if (!savePreference('theme', theme))
      setError('主题已切换，但无法保存偏好。请检查本机存储是否可用。');
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () =>
      (document.documentElement.dataset.theme =
        theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme);
    apply();
    void bridge.setWindowPreferences({ theme }).catch((e: unknown) => {
      if (mounted.current) setError(e instanceof Error ? e.message : '窗口主题同步失败');
    });
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme, preferencesReady]);
  useEffect(() => {
    let current = true;
    void bridge
      .getWindowPreferences()
      .then((preferences) => {
        if (!current) return;
        setCloseBehaviorState(preferences.closeBehavior);
        if (isDesktop) setTheme(preferences.theme);
        setPreferencesReady(true);
        if (preferences.error) setError(preferences.error);
      })
      .catch((e: unknown) => {
        if (current) {
          setError(e instanceof Error ? e.message : '窗口偏好读取失败');
          setPreferencesReady(true);
        }
      });
    return () => {
      current = false;
    };
  }, []);
  async function setCloseBehavior(value: CloseBehavior) {
    const preferences = await bridge.setWindowPreferences({ closeBehavior: value });
    setCloseBehaviorState(preferences.closeBehavior);
  }
  const go = (p: string) => {
    setPage(p);
    setError('');
  };
  return (
    <Context.Provider
      value={{
        overview,
        wifi,
        refresh,
        scan,
        scanning,
        error,
        overviewError,
        setError,
        jobs,
        samples,
        notify,
        page,
        go,
        adapterId,
        setAdapterId,
        rates,
        theme,
        setTheme,
        closeBehavior,
        setCloseBehavior,
      }}
    >
      {children}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button aria-label="关闭通知" onClick={() => setToast('')}>
            ×
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
export function useApp() {
  const value = useContext(Context);
  if (!value) throw new Error('App provider missing');
  return value;
}
export function useJob(kind: string) {
  const { jobs, samples } = useApp();
  const [id, setId] = useState('');
  const job = jobs.find((j) => j.id === id) ?? jobs.find((j) => j.kind === kind);
  return { job, samples: job ? (samples[job.id] ?? []) : [], setId };
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [data, setData] = useState<unknown>(null);
  const { notify } = useApp();
  const sequence = useRef(0);
  const running = useRef(0);
  useEffect(
    () => () => {
      sequence.current++;
    },
    [],
  );
  async function run<T>(action: () => Promise<T>, success?: string): Promise<T | undefined> {
    const ticket = ++sequence.current;
    running.current++;
    const restoreDraft = activeFormDraft();
    setBusy(true);
    setError('');
    try {
      const value = await action();
      if (ticket !== sequence.current) return undefined;
      setData(value);
      if (success) notify(success);
      return value;
    } catch (e) {
      if (ticket !== sequence.current) return undefined;
      restoreDraft();
      setError(e instanceof Error ? e.message : '操作未完成');
      return undefined;
    } finally {
      running.current--;
      if (!running.current) setBusy(false);
    }
  }
  return { busy, error, data, setData, run };
}
