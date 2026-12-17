# Bro Play

**Hey bro, let’s play.** An original, responsive Ludo site with local, computer and genuine server-authoritative online matches.

## Run locally

Requires Node.js 20.9 or newer.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

In a second terminal:

```powershell
npm run server
```

Open <http://localhost:3000>. Computer and local play run without the game server. For online play, use two browser contexts; create a private room and share its code or have both choose the same public player count. `NEXT_PUBLIC_GAME_SERVER_URL` defaults to `ws://localhost:2567` for development.

## Verify

```powershell
npm run typecheck
npm test
npm run build
```

The tests cover 2–6 player paths, major classic rules and a two-client authoritative room flow. Browser layout and physical device testing remain manual.

## Architecture

```mermaid
flowchart TD
  Browser[Desktop and mobile Next.js PWA] -->|roll and move intentions| WS[Node WebSocket game server]
  Browser -->|local and computer games| Rules[Pure Ludo rules]
  WS --> Rules
  WS -->|optional snapshots| Disk[Persistent EBS volume]
```

The browser never supplies online dice results or token positions. The server verifies identities, action IDs, versions and turns. The same pure rules module drives local and online games. Room chat is text-only, kept in a bounded in-memory list and optional room snapshot. Unregistered guests are identified by random server-issued credentials stored in that browser. Match data in `DATA_FILE` is not encrypted; protect the EBS volume and its backups. This is suitable for a small test deployment, not a multi-node production service.

See [rules](docs/RULES.md), [design system](docs/DESIGN_SYSTEM.md), [roadmap](docs/ROADMAP.md) and [AWS deployment](docs/DEPLOY_AWS.md).

## Implementation status

| Capability | Status |
| --- | --- |
| 2–6 player Ludo, four-seat and six-seat boards | Working, unit tested |
| Local pass-and-play and three bot difficulties | Working |
| Online public matching by player count, private codes, guest reconnect, server dice, timed turns | Working on one server process; two-client integration tested |
| Text chat | Working in rooms; basic rate and length limits |
| Restart recovery | Optional single-node disk snapshots when `DATA_FILE` is set |
| PWA install and cached local resources | Implemented; device-specific offline behavior unverified |
| PostgreSQL, Redis, accounts, rankings, friends, voice, moderation, other games | Future milestones |

No voice connection or online activity count is fabricated. Online play needs a live server and internet access. Room snapshots are not a substitute for a database or comprehensive audit log.
