# tailnet-doctor

Diagnostic toolkit for Tailscale tailnet connectivity ? port reachability, ACL policy, routing, and daemon health.

## Status

[![bun](https://img.shields.io/badge/runtime-bun-000?logo=bun)](https://bun.sh)
[![typescript](https://img.shields.io/badge/language-TypeScript-3178C6?logo=typescript)](https://typescriptlang.org)
[![biome](https://img.shields.io/badge/lint-biome-60A5FA?logo=biome)](https://biomejs.dev)

## Install

```bash
cd /home/toxic/estate/ranch/tailnet-doctor
bun install
```

## Run

```bash
bun start          # full doctor report
bun test           # unit tests
bun run lint       # biome check
bun run fmt        # biome format
```

## What it checks

| Check | Description |
|-------|-------------|
| **TCP reachability** | Full handshake to target:port over tailnet |
| **UDP probe** | Hole-punch probe for hbbs (RustDesk ID server, 25221) |
| **Route validation** | `ip route get` must egress via `tailscale0`/`tsd`, not LAN |
| **Daemon health** | All `tailscaled*` systemd units active |

## Example output

```
=== tailnet-doctor report ===

? TCP 100.72.199.93:22: connected
? TCP 100.72.199.93:25221: connected
? UDP 100.72.199.93:25221: probe sent
? Route to 100.72.199.93: 100.72.199.93 dev tailscale0 table 52
? Daemon: tailscaled.service: active running

Summary: 5/5 OK, 0 warnings, 0 critical
```

## Architecture

See [docs/architecture.md](docs/architecture.md) for component details and known failure modes (including the 2026-10-15 multi-tailscaled route stomping incident).

## Usage

See [docs/usage.md](docs/usage.md) for config options and troubleshooting.

## License

MIT
