// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, afterEach, vi, it, expect } from 'vitest';
import { bridge } from '../shared/bridge';
import { AppProvider } from '../shared/context';
import { HistoryPage } from './History';
vi.mock('../shared/bridge', async (original) => ({
  ...(await original<typeof import('../shared/bridge')>()),
  isUiQa: true,
}));
beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  Object.defineProperty(document.documentElement, 'clientWidth', {
    configurable: true,
    value: 1024,
  });
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    value: 768,
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this === document.documentElement
      ? new DOMRect(0, 0, 1024, 768)
      : new DOMRect(20, 20, 160, 36);
  });
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it('drops stale and in-flight comparisons as soon as either selection changes', async () => {
  const user = userEvent.setup();
  const records = ['A', 'B', 'C'].map((id) => ({
    id,
    type: 'ping',
    title: '记录 ' + id,
    createdAt: '2026-10-11T08:00:00Z',
  }));
  let release!: (value: unknown) => void;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  vi.spyOn(bridge, 'call').mockImplementation(async (method, params) => {
    if (method === 'history.list') return records;
    if (method === 'history.read') {
      if (params?.id === 'C') return pending;
      return { data: { avgMs: params?.id === 'A' ? 6 : 10 } };
    }
    throw new Error('unexpected method ' + method);
  });
  render(
    <AppProvider>
      <HistoryPage />
    </AppProvider>,
  );
  const select = async (name: string, id: string) => {
    await user.click(await screen.findByRole('combobox', { name }));
    await user.click(screen.getByRole('option', { name: new RegExp('记录 ' + id) }));
  };
  await select('调整前', 'A');
  await select('调整后', 'B');
  const compare = screen.getByRole('button', { name: '比较变化' });
  await user.click(compare);
  expect(await screen.findByText('平均延迟 (ms)')).toBeTruthy();
  await select('调整后', 'A');
  expect(screen.queryByText('平均延迟 (ms)')).toBeNull();
  expect((compare as HTMLButtonElement).disabled).toBe(true);
  await select('调整后', 'C');
  await user.click(compare);
  expect(await screen.findByText('正在比较…')).toBeTruthy();
  await select('调整前', 'B');
  await act(async () => {
    release({ data: { avgMs: 31 } });
    await pending;
  });
  expect(screen.queryByText('平均延迟 (ms)')).toBeNull();
});
