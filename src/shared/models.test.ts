import { describe, expect, it } from 'vitest';
import { formatEndpoint } from './models';

describe('connection endpoints', () => {
  it('keeps IPv4 and IPv6 addresses distinguishable from their port', () => {
    expect(formatEndpoint('192.0.2.12', 443)).toBe('192.0.2.12:443');
    expect(formatEndpoint('2001:db8::12', 443)).toBe('[2001:db8::12]:443');
    expect(formatEndpoint('[::1]', 53)).toBe('[::1]:53');
    expect(formatEndpoint('192.0.2.12', null)).toBe('192.0.2.12:—');
  });
});
