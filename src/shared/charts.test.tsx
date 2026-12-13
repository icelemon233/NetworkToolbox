// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { ChannelChart, channelInRange } from './charts';
import type { WifiNetwork } from './models';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function network(overrides: Partial<WifiNetwork>): WifiNetwork {
  return {
    ssid: 'Synthetic-Lab',
    bssid: '02:00:00:00:00:01',
    interfaceId: 'fixture',
    rssi: -61,
    quality: 60,
    frequency: 5220,
    channel: 44,
    band: '5 GHz',
    width: 80,
    centerFrequency: 5210,
    utilization: null,
    stations: null,
    security: 'WPA2',
    connected: false,
    protocol: 'Wi-Fi 5',
    ...overrides,
  };
}

describe('channel chart', () => {
  it('omits empty frequency sections and preserves sites with unknown bandwidth', () => {
    expect(channelInRange(network({}), 5170, 5330)).toBe(true);
    expect(channelInRange(network({}), 5735, 5835)).toBe(false);
    expect(
      channelInRange(network({ frequency: 5745, centerFrequency: null, width: null }), 5735, 5835),
    ).toBe(true);
    expect(
      channelInRange(network({ frequency: 5745, centerFrequency: null, width: null }), 5170, 5330),
    ).toBe(false);
  });
  it('keeps overlapping networks separately readable and identifies duplicate names', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    const { container } = render(
      <ChannelChart
        title="5 GHz · 36–64"
        min={5170}
        max={5330}
        networks={[
          network({ connected: true }),
          network({ bssid: '02:00:00:00:00:02' }),
          network({ ssid: 'Synthetic-Overlap', bssid: '02:00:00:00:00:03' }),
          network({ ssid: 'Outside', bssid: '02:00:00:00:00:04', frequency: 5335, width: null }),
        ]}
      />,
    );
    const list = screen.getByRole('list', { name: '5 GHz · 36–64 热点' });
    const entries = within(list).getAllByRole('listitem');
    expect(entries).toHaveLength(3);
    expect(list.textContent).toContain('Synthetic-Overlap');
    expect(list.textContent).toContain('02:00:00:00:00:01');
    expect(list.textContent).toContain('02:00:00:00:00:02');
    expect(list.textContent).toContain('当前');
    expect(list.textContent).not.toContain('Outside');
    expect(container.querySelectorAll('svg path')).toHaveLength(3);
    expect(container.querySelector('svg text.network-label')).toBeNull();
  });

  it('keeps an unknown bandwidth as a marker instead of inventing an envelope', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    const { container } = render(
      <ChannelChart
        title="5 GHz"
        min={5170}
        max={5330}
        networks={[network({ width: null, centerFrequency: null })]}
      />,
    );
    const path = container.querySelector('svg path');
    expect(path?.getAttribute('fill')).toBe('none');
    expect(path?.getAttribute('stroke-dasharray')).toBe('5 4');
    expect(screen.getByRole('list', { name: '5 GHz 热点' }).textContent).toContain('Synthetic-Lab');
  });
});
