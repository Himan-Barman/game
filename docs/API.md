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

WebSocket commands: `hello`, `create {capacity}`, `find {capacity}`, `join {code}`, `ready {value}`, `start`, `addBot`, `leave`, `chat {text}`, `roll {actionId,version}`, `move {actionId,version,token}`, `voiceJoin`, `voiceLeave`, `voiceSignal {to,signal}`. The server generates dice, checks legal moves and turn ownership, and returns room state plus `ack {actionId,version}` for committed actions. Registered identity comes from the session cookie, not a client ID. Voice SDP/ICE is relayed only between opted-in members of one room.
