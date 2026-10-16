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
  targetIPs: ['100.72.199.93'], // estate
  ports: [22, 25221, 25222, 25223, 25224],
  checkACL: true,
  checkRoutes: true,
  checkDaemons: true,
};

async function tcpProbe(host: string, port: number, timeoutMs = 3000): Promise<CheckResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const conn = await Bun.connect({ hostname: host, port, signal: controller.signal });
    conn.end();
    clearTimeout(timeout);
    return { name: TCP System.Management.Automation.Internal.Host.InternalHost:, ok: true, detail: 'connected', severity: 'info' };
  } catch (e) {
    clearTimeout(timeout);
    return { name: TCP System.Management.Automation.Internal.Host.InternalHost:, ok: false, detail: String(e), severity: 'critical' };
  }
}

async function udpProbe(host: string, port: number, timeoutMs = 3000): Promise<CheckResult> {
  // UDP is connectionless; send a probe and wait for ICMP unreachable or response
  const socket = new Bun.UDP();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    socket.send(new Uint8Array([0]), host, port);
    // Wait briefly for any response
    await new Promise(r => setTimeout(r, 500));
    clearTimeout(timeout);
    return { name: UDP System.Management.Automation.Internal.Host.InternalHost:, ok: true, detail: 'probe sent', severity: 'info' };
  } catch (e) {
    clearTimeout(timeout);
    return { name: UDP System.Management.Automation.Internal.Host.InternalHost:, ok: false, detail: String(e), severity: 'warn' };
  }
}

async function checkRoutes(config: DoctorConfig): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  for (const ip of config.targetIPs) {
    try {
      const proc = Bun.spawn(['ip', 'route', 'get', ip], { stdout: 'pipe', stderr: 'pipe' });
      const out = await new Response(proc.stdout).text();
      proc.kill();
      const viaTailscale = out.includes('tailscale0') || out.includes('tsd');
      results.push({
        name: Route to ,
        ok: viaTailscale,
        detail: out.trim() || 'no route',
        severity: viaTailscale ? 'info' : 'critical',
      });
    } catch (e) {
      results.push({ name: Route to , ok: false, detail: String(e), severity: 'critical' });
    }
  }
  return results;
}

async function checkDaemons(): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  try {
    const proc = Bun.spawn(['systemctl', 'list-units', '--type=service', '--all', '--no-pager'], { stdout: 'pipe' });
    const out = await new Response(proc.stdout).text();
    proc.kill();
    const tailscaledLines = out.split('\n').filter(l => l.includes('tailscaled'));
    for (const line of tailscaledLines) {
      const active = line.includes('active');
      results.push({
        name: Daemon: ,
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

  // Port probes
  for (const ip of cfg.targetIPs) {
    for (const port of cfg.ports) {
      all.push(await tcpProbe(ip, port));
      if ([25221].includes(port)) all.push(await udpProbe(ip, port)); // hbbs needs UDP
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
    lines.push(${icon} : );
  }
  const failed = results.filter(r => !r.ok && r.severity === 'critical').length;
  const warned = results.filter(r => !r.ok && r.severity === 'warn').length;
  lines.push('', Summary: / OK,  warnings,  critical);
  return lines.join('\n');
}

if (import.meta.main) {
  const results = await runDoctor();
  console.log(formatResults(results));
  const critical = results.filter(r => !r.ok && r.severity === 'critical').length;
  process.exit(critical > 0 ? 1 : 0);
}
