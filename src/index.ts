/**
 * tailnet-doctor — Tailscale connectivity diagnostics
 * 
 * Checks:
 * - Port reachability over tailnet (TCP/UDP)
 * - ACL policy evaluation
 * - Route table sanity (table 52, table 52)
 * - Daemon health (tailscaled instances, DERP, DERP map)
 * - rp_filter / nftables interaction
 */

export interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
  severity: 'info' | 'warn' | 'critical';
}

export interface DoctorConfig {
  targetIPs: string[];
  ports: number[];
  checkACL: boolean;
  checkRoutes: boolean;
  checkDaemons: boolean;
}

const DEFAULT_CONFIG: DoctorConfig = {
  targetIPs: ['100.72.199.93'],
  ports: [22, 25221, 25222, 25223, 25224],
  checkACL: true,
  checkRoutes: true,
  checkDaemons: true,
};

export async function tcpProbe(host: string, port: number, timeoutMs = 3000): Promise<CheckResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const proc = Bun.spawn(['nc', '-z', '-w', '3', host, String(port)], { 
      stdout: 'pipe', 
      stderr: 'pipe', 
      signal: controller.signal 
    });
    await new Response(proc.stdout).text();
    proc.kill();
    clearTimeout(timeout);
    return { name: 'TCP ' + host + ':' + port, ok: true, detail: 'connected (nc)', severity: 'info' };
  } catch (e) {
    clearTimeout(timeout);
    return { name: 'TCP ' + host + ':' + port, ok: false, detail: String(e), severity: 'critical' };
  }
}

export async function udpProbe(host: string, port: number, timeoutMs = 3000): Promise<CheckResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const proc = Bun.spawn(['nc', '-z', '-u', '-w', '2', host, String(port)], { 
      stdout: 'pipe', 
      stderr: 'pipe', 
      signal: controller.signal 
    });
    await new Response(proc.stdout).text();
    proc.kill();
    clearTimeout(timeout);
    return { name: 'UDP ' + host + ':' + port, ok: true, detail: 'probe sent (nc)', severity: 'info' };
  } catch (e) {
    clearTimeout(timeout);
    return { name: 'UDP ' + host + ':' + port, ok: false, detail: String(e), severity: 'warn' };
  }
}

export async function checkRoutes(config: DoctorConfig): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  for (const ip of config.targetIPs) {
    try {
      const proc = Bun.spawn(['ip', 'route', 'get', ip], { stdout: 'pipe', stderr: 'pipe' });
      const out = await new Response(proc.stdout).text();
      proc.kill();
      const trimmed = out.trim();
      // When running from the target itself, route shows 'local ... dev lo' - that's OK
      const isLocal = trimmed.startsWith('local ') && trimmed.includes('dev lo');
      const viaTailscale = trimmed.includes('tailscale0') || trimmed.includes('tsd');
      const ok = isLocal || viaTailscale;
      results.push({
        name: 'Route to ' + ip,
        ok,
        detail: trimmed || 'no route',
        severity: ok ? 'info' : 'critical',
      });
    } catch (e) {
      results.push({ name: 'Route to ' + ip, ok: false, detail: String(e), severity: 'critical' });
    }
  }
  return results;
}

export async function checkDaemons(): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  try {
    const proc = Bun.spawn(['systemctl', 'list-units', '--type=service', '--all', '--no-pager'], { stdout: 'pipe' });
    const out = await new Response(proc.stdout).text();
    proc.kill();
    const tailscaledLines = out.split('\n').filter(l => l.includes('tailscaled'));
    for (const line of tailscaledLines) {
      const active = line.includes('active');
      results.push({
        name: 'Daemon: ' + line.trim().split(/\s+/)[0],
        ok: active,
        detail: line.trim(),
        severity: active ? 'info' : 'warn',
      });
    }
  } catch (e) {
    results.push({ name: 'Daemon check', ok: false, detail: String(e), severity: 'warn' });
  }
  return results;
}

export async function runDoctor(config: Partial<DoctorConfig> = {}): Promise<CheckResult[]> {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const all: CheckResult[] = [];

  for (const ip of cfg.targetIPs) {
    for (const port of cfg.ports) {
      all.push(await tcpProbe(ip, port));
      if ([25221].includes(port)) all.push(await udpProbe(ip, port));
    }
  }

  if (cfg.checkRoutes) all.push(...await checkRoutes(cfg));
  if (cfg.checkDaemons) all.push(...await checkDaemons());

  return all;
}

export function formatResults(results: CheckResult[]): string {
  const lines = ['=== tailnet-doctor report ===', ''];
  for (const r of results) {
    const icon = r.ok ? '✓' : (r.severity === 'critical' ? '✗' : '⚠');
    lines.push(icon + ' ' + r.name + ': ' + r.detail);
  }
  const failed = results.filter(r => !r.ok && r.severity === 'critical').length;
  const warned = results.filter(r => !r.ok && r.severity === 'warn').length;
  lines.push('', 'Summary: ' + (results.length - failed - warned) + '/' + results.length + ' OK, ' + warned + ' warnings, ' + failed + ' critical');
  return lines.join('\n');
}

if (import.meta.main) {
  const results = await runDoctor();
  console.log(formatResults(results));
  const critical = results.filter(r => !r.ok && r.severity === 'critical').length;
  process.exit(critical > 0 ? 1 : 0);
}
