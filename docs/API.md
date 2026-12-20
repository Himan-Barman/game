# API and game protocol

All account endpoints live under `/api/`. POST requests require JSON, the exact configured `Origin`, and `X-Broplay-Request: 1`. The session is an HttpOnly cookie. Failed requests return `{ "error": "..." }` with an HTTP error code.

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `config`, `me` | GET | Service availability and current account |
| `register`, `login`, `logout` | POST | Create account, sign in, revoke session |
| `verification`, `verify-email` | POST | Send/consume an email verification token |
| `forgot-password`, `reset-password` | POST | Send/consume a one-use password-reset token |
| `password`, `delete-account` | POST | Change credentials or delete an account |
| `profile`, `settings`, `history`, `friends` | GET | Account profile, preferences, match history, social list |
| `profile`, `avatar`, `settings` | POST | Update profile, uploaded avatar, preferences |
| `friends/request`, `friends/respond`, `block`, `invite`, `report` | POST | Social and player safety actions |
| `admin`, `admin/moderate` | GET / POST | Role-protected monitoring and moderation |
| `voice-config` | GET | STUN and optional time-limited TURN credentials |

WebSocket commands include `hello`, `create {capacity}`, `find {capacity}`, `join {code,resume?}`, `ready {value}`, `start`, `addBot`, `leave`, `chat {text,recipients?}`, `roll {actionId,version}`, `move {actionId,version,token}`, `voiceJoin {microphone,speaker}`, `voiceLeave`, and `voiceSignal {to,signal}`. The server generates dice, checks legal moves and turn ownership, and returns room state plus `ack {actionId,version}` for committed actions. Registered identity comes from the session cookie.

Voice signalling is relayed when one member enables their microphone for another member who enables their speaker for the sender. Each direction is authorized separately. Leaving a started match closes the room for all members and sends `left {matchEnded:true}`. A reconnect with `resume:true` receives the same event if its room has closed.

Room snapshots include `serverTime` (Unix milliseconds), `deadline`, and versioned Ludo state with `ruleset`, `engineVersion` and a structured `lastEvent`. Every accepted roll/move increments the state version once. The latest 256 player-scoped action receipts are persisted: repeating the same request returns the original committed version; changing the body under the same ID is rejected. Stale requests receive the current room snapshot. A restart restores the stored deadline rather than granting a fresh turn.
