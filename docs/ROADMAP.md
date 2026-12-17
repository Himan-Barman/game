# Bro Play roadmap

## Current vertical slice

- [x] Original responsive landing and game interface
- [x] Pure Ludo engine for four-seat and six-seat boards, 2–6 players
- [x] Local pass-and-play and computer opponents
- [x] Authoritative WebSocket private rooms with guest reconnect and chat
- [x] Optional disk snapshots and process-restart room recovery on one node
- [ ] PostgreSQL persistence, accounts, ranked matchmaking, and moderation
- [ ] LiveKit voice, friends, achievements, additional games

The supplied brief describes the long-term target. Current release scope is explicitly narrower. Online rooms run in one process. Set `DATA_FILE` on durable storage to restore rooms after restart; this remains a single-node solution and is not a substitute for PostgreSQL. No fake player counts or simulated voice UI are shown.

## Next milestones

1. Persist match snapshots and action log in PostgreSQL; add account authentication and recovery.
2. Add public matchmaking and Redis-backed presence and room routing after measuring single-node load.
3. Add LiveKit voice with server-issued room tokens, consent, blocking, and age controls.
4. Add profiles, social features, rankings, cosmetics, then other games.

## Technical decisions

The first deployment uses a static-heavy Next.js front end plus a persistent Node WebSocket process. A tiny AWS instance has limited memory, so PostgreSQL, Redis, and LiveKit are deferred rather than claiming they fit within free-tier capacity. WebSocket messages carry intentions; the server generates online dice and validates every turn. Rules are shared between browser and server. The networking layer can later be replaced by Colyseus without rewriting rules or board geometry.

References reviewed: [Next.js deployment](https://nextjs.org/docs/app/getting-started/deploying), [Colyseus](https://docs.colyseus.io/), [PWA guidance](https://web.dev/learn/pwa/), [Ludo King features](https://ludoking.com/features), [Chess.com](https://www.chess.com/), [Board Game Arena](https://en.boardgamearena.com/), [Discord](https://discord.com/).
