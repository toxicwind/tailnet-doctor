import { describe, it, expect, beforeAll } from 'bun:test';
import { runDoctor, formatResults, checkRoutes } from '../src/index';

describe('tailnet-doctor', () => {
  it('formats results without throwing', () => {
    const mock = [
      { name: 'TCP 100.72.199.93:22', ok: true, detail: 'connected', severity: 'info' as const },
      { name: 'TCP 100.72.199.93:25221', ok: false, detail: 'timeout', severity: 'critical' as const },
      { name: 'Route to 100.72.199.93', ok: true, detail: '100.72.199.93 dev tailscale0', severity: 'info' as const },
    ];
    const out = formatResults(mock);
    expect(out).toContain('✓ TCP 100.72.199.93:22');
    expect(out).toContain('✗ TCP 100.72.199.93:25221');
    expect(out).toContain('Summary:');
  });

  it('checkRoutes parses ip route get output', async () => {
    const results = await checkRoutes({ targetIPs: ['100.72.199.93'], ports: [], checkACL: false, checkRoutes: true, checkDaemons: false });
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].name).toBe('Route to 100.72.199.93');
  });
});
