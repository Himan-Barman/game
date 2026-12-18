# Bro Play

Bro Play is a Ludo gaming platform with a charcoal-black design, 2?6 player local and computer modes, online rooms, real accounts, match history, text chat, and opt-in WebRTC voice.

## Local setup

Use Node.js 24 LTS. Run `npm ci`, copy `.env.example` to `.env.local`, then run `npm run dev` and `npm run server` in separate terminals. The example uses a persistent embedded PostgreSQL database under `data/` for local development. Production uses the PostgreSQL container in `compose.production.yaml`.

Accounts, friends, history, and administration require the game server and database. Local and computer matches work without them. Email verification and password reset require a verified Resend sender and key. TURN configuration is needed for reliable voice across restrictive networks.

## Checks

Run `npm run typecheck`, `npm test`, `npm run build`, and `python tests/browser-smoke.py`. The browser test uses two isolated Chrome contexts and a development database; do not run it against production.

The authoritative WebSocket server uses one game process. Do not add game replicas without room ownership and routing. Details are in [API](docs/API.md), [upgrade status](docs/PLATFORM_UPGRADE.md), [service configuration](docs/SERVICES.md), and [deployment](docs/DEPLOY_AWS.md).
