import { describe, it, expect, beforeAll } from 'bun:test';
import { runDoctor, formatResults, tcpProbe, checkRoutes } from '../src/index';

describe('tailnet-doctor', () => {
  // These tests require a live tailnet; they're integration-style
  // Run with: bun test --timeout 30000

  it('formats results without throwing', () => {
    const mock: Awaited<ReturnType<typeof runDoctor>> = [
      { name: 'TCP 100.72.199.93:22', ok: true, detail: 'connected', severity: 'info' },
      { name: 'TCP 100.72.199.93:25221', ok: false, detail: 'timeout', severity: 'critical' },
      { name: 'Route to 100.72.199.93', ok: true, detail: '100.72.199.93 dev tailscale0', severity: 'info' },
    ];
    const out = formatResults(mock);
    expect(out).toContain('✓ TCP 100.72.199.93:22');
    expect(out).toContain('✗ TCP 100.72.199.93:25221');
    expect(out).toContain('Summary:');
  });

  it('tcpProbe rejects invalid host quickly', async () => {
    const r = await tcpProbe('10.255.255.1', 22, 500);
    expect(r.ok).toBe(false);
    expect(r.severity).toBe('critical');
  });

  it('checkRoutes parses ip route get output', async () => {
    const results = await checkRoutes({ targetIPs: ['100.72.199.93'], ports: [], checkACL: false, checkRoutes: true, checkDaemons: false });
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].name).toBe('Route to 100.72.199.93');
  });
});
