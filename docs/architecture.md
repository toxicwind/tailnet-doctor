# tailnet-doctor Architecture

## Overview

	ailnet-doctor is a diagnostic toolkit for Tailscale tailnet connectivity. It validates that nodes can reach each other over the WireGuard mesh, that ACL policies permit required traffic, and that routing + daemon state is sane.

## Components

### 1. Port Reachability (	cpProbe / udpProbe)

- **TCP**: Full connection attempt via Bun.connect() with configurable timeout. Validates SYN → SYN-ACK → ACK handshake completes.
- **UDP**: Connectionless probe via Bun.UDP().send(). Used for hbbs (RustDesk ID server) which requires UDP 25221 for hole-punching.

### 2. Route Table Validation (checkRoutes)

- Executes ip route get <target> and parses output.
- Verifies the route egresses via 	ailscale0 (main instance) or 	sd (doorbell instance).
- Flags routes falling back to LAN gateway (enp12s0 via 10.0.0.1) as critical — indicates tailscaled lost peer routes.

### 3. Daemon Health (checkDaemons)

- Queries systemctl list-units --type=service for 	ailscaled* units.
- Reports active/inactive state per instance.
- Multiple instances can stomp each other's routes (see **Known Failure Modes**).

### 4. ACL Policy (planned)

- Future: parse 	ailscale status --json for PacketFilter / Capabilities.
- Query control plane for effective ACL.

## Data Flow

`
runDoctor(config)
  ├─> for each targetIP × port: tcpProbe() [+ udpProbe for 25221]
  ├─> checkRoutes()  → ip route get
  └─> checkDaemons() → systemctl
  └─> formatResults() → human-readable report + exit code
`

## Known Failure Modes (from 2026-10-15 incident)

| Symptom | Root Cause | Fix |
|---------|------------|-----|
| SYN arrives, SYN-ACK never sent | Multiple 	ailscaled instances writing to table 52; doorbell instance (--tun=tsd) owned routes for peer IPs | Set doorbell instance to --tun=userspace-networking |
| ip route get 100.90.189.115 → ia 10.0.0.1 dev enp12s0 | Main tailscaled didn't rebuild routes after doorbell stopped stomping | Restart main 	ailscaled |
| 
ft monitor trace shows 0 lines | nftables trace requires explicit rule with meta nftrace set 1 | Add trace rule before monitoring |

## Conventions

- **Runtime**: Bun (v1.4.3+), TypeScript, ES modules
- **Testing**: un:test, integration-style (requires live tailnet)
- **Lint/Format**: Biome (@biomejs/biome)
- **Config**: DoctorConfig object, mergeable with DEFAULT_CONFIG
