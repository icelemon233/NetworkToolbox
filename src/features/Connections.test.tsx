// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, vi, it, expect } from 'vitest';
import { bridge } from '../shared/bridge';
import { AppProvider } from '../shared/context';
import { ConnectionsPage } from './LocalNetwork';
vi.mock('../shared/bridge', async (original) => ({
  ...(await original<typeof import('../shared/bridge')>()),
  isUiQa: true,
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('starting a separate task keeps connection rows and the active filter intact', async () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  vi.spyOn(bridge, 'call').mockImplementation(async (method) => {
    if (method === 'connections')
      return {
        rows: [
          {
            protocol: 'TCP',
            pid: 12,
            process: 'Desktop',
            localAddress: '192.0.2.1',
            localPort: 45000,
            remoteAddress: '2001:db8::7',
            remotePort: 443,
            state: 'Established',
          },
          {
            protocol: 'UDP',
            pid: 15,
            process: 'Second',
            localAddress: '192.0.2.2',
            localPort: 46100,
            state: '',
          },
        ],
      };
    if (method === 'traffic.start') return { jobId: 'synthetic-task' };
    throw Error('Unexpected request');
  });
  const user = userEvent.setup();
  render(
    <AppProvider>
      <ConnectionsPage />
    </AppProvider>,
  );
  await screen.findByText('Desktop');
  await user.type(screen.getByRole('textbox', { name: '搜索进程或连接地址' }), 'desktop');
  expect(screen.queryByText('Second')).toBeNull();
  await user.click(screen.getByRole('button', { name: '启动流量监测' }));
  expect(screen.getByText('[2001:db8::7]:443')).toBeTruthy();
  expect(screen.queryByText('Second')).toBeNull();
});
