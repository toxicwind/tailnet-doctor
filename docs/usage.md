# tailnet-doctor Usage

## Quick Start

```bash
cd /home/toxic/estate/ranch/tailnet-doctor
bun install
bun start                    # run full doctor against default target (estate)
bun test                     # run unit tests
bun run lint                 # biome check
bun run fmt                  # biome format
```

## Configuration

Pass a `DoctorConfig` object to `runDoctor()`:

```typescript
import { runDoctor, formatResults } from "./src/index";

const results = await runDoctor({
  targetIPs: ["100.72.199.93", "100.86.83.77"],  // estate, almalinux-server
  ports: [22, 25221, 25222, 25223, 25224, 41641],
  checkACL: true,
  checkRoutes: true,
  checkDaemons: true,
});
console.log(formatResults(results));
```

### Config Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `targetIPs` | `string[]` | `["100.72.199.93"]` | Tailscale IPs to probe |
| `ports` | `number[]` | `[22, 25221, 25222, 25223, 25224]` | TCP ports to test; 25221 also gets UDP |
| `checkACL` | `boolean` | `true` | Placeholder for future ACL evaluation |
| `checkRoutes` | `boolean` | `true` | Run `ip route get` for each target |
| `checkDaemons` | `boolean` | `true` | Check `tailscaled*` systemd units |

## CLI (planned)

```bash
# Future: bun src/index.ts --target 100.72.199.93 --ports 22,25221,25222
```

## Exit Codes

- `0` ? all critical checks pass
- `1` ? one or more critical checks failed
- `2` ? usage error / config error

## Example Output

```
=== tailnet-doctor report ===

? TCP 100.72.199.93:22: connected
? TCP 100.72.199.93:25221: connected
? UDP 100.72.199.93:25221: probe sent
? Route to 100.72.199.93: 100.72.199.93 dev tailscale0 table 52
? Daemon: tailscaled.service: active running

Summary: 5/5 OK, 0 warnings, 0 critical
```

## Troubleshooting

### "Connection timed out" on tailnet ports

1. Run `tailnet-doctor` ? it will show which checks fail
2. Check `ip route get <target>` ? must show `dev tailscale0` or `dev tsd`
3. If route falls back to LAN gateway (`via 10.0.0.1 dev enp12s0`), restart main `tailscaled`:
   ```bash
   sudo systemctl restart tailscaled
   ```
4. Check for multiple `tailscaled` instances:
   ```bash
   pgrep -a tailscaled
   ```
   Only one should use `--tun=tsd` or kernel TUN; others must use `--tun=userspace-networking`.

### "No route to host" on UDP

- UDP is connectionless; `udpProbe` only verifies the packet leaves the interface.
- For hbbs (RustDesk), verify `ss -lunp | grep 25221` shows the socket.

## Integration with estate

The project lives in `ranch/tailnet-doctor/` which is **gitignored** in the estate repo root (`.gitignore:1210`). It's a standalone tool, not part of the estate monorepo build.

To add a mise task for it:

```toml
# /home/toxic/estate/mise/tasks/tailnet-doctor
#!/usr/bin/env bash
cd /home/toxic/estate/ranch/tailnet-doctor
bun run start
```
