# Bro Play upgrade status

The site now uses a shared charcoal-black palette (`#0b0c0e`), neutral raised surfaces, warm ivory for select cards, and restrained blue accents. Home, setup, arena, and account pages share the same design tokens and fonts. Phone portrait and landscape game screens fit the viewport.

The Ludo rules remain in `games/ludo/engine.ts`. The arena has a rounded Three.js die with recessed pips, cannon-es gravity and collisions, soft shadows, and synthesized impact audio. A deterministic model rotation maps the server dice result to the visible landing face before the roll begins. Reduced-motion and low-memory devices use the lightweight fallback. Token selection waits for animation completion.

PostgreSQL migrations define accounts, sessions, profiles, friendships, rooms, matches, results, chat, and moderation records. The WebSocket server serializes actions and commits state before broadcasting. It still has one room owner process: multiple game replicas need distributed room routing and coordination before they can be enabled. Redis is not required by this single-process deployment.

Accounts use Argon2id, hashed opaque session tokens, HttpOnly cookies, Origin and custom-header CSRF checks, one-use password reset links, and server-side roles. Email delivery needs a verified Resend sender and key. Voice uses opt-in WebRTC with STUN and optional TURN; a relay is needed for reliable connections across restrictive networks. Google login is not enabled.

Validation: 38 unit/integration tests passed. An isolated two-browser test passed registration, private rooms, synchronized rolls, text chat, WebGL dice, synthetic-microphone WebRTC, mute, push-to-talk, reconnect, password change, and game viewport overflow checks at 1440×900, 390×844, 360×640 and 844×390. Real-device voice, TURN, external email delivery, and load capacity remain unverified.

Research references: [Next.js authentication](https://nextjs.org/docs/app/guides/authentication), [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [node-postgres transactions](https://node-postgres.com/features/transactions), [Three.js](https://threejs.org/docs/), [Node.js releases](https://nodejs.org/en/about/previous-releases), and [PostgreSQL support](https://www.postgresql.org/support/versioning/).
