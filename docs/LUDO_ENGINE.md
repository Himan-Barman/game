# Ludo engine review and upgrade

Research reviewed on 20 December 2026. The runtime is shared TypeScript with an authoritative WebSocket server; this upgrade does not change hosting or introduce a second game service.

## Research decisions

- Ludo editions differ. [Masters of Games](https://www.mastersofgames.com/rules/ludo-rules-instructions-guide.htm) describes blocking and an entry convention that differ from Bro Play's existing mobile-style game. Keep the published Bro Play variant explicit instead of mixing rules from different editions. `broplay-classic-v1` identifies that ruleset in every new snapshot.
- [Ludo King's FAQ](https://ludoking.com/faq) describes independently generated dice. Bot difficulty must affect decisions only. Bro Play never changes dice odds for bots, wins, losses or purchases.
- [Colyseus state synchronization](https://docs.colyseus.io/state) assigns mutations to the server and inputs to clients. Apply that authority boundary to our existing WebSocket implementation. A transport migration is unnecessary for a turn-based game with at most six players.
- [Colyseus reconnection guidance](https://docs.colyseus.io/room/reconnection) restores full state. Bro Play also restores the pending deadline and accepted-action receipts, so recovery does not repeat a move or reset a minute-long turn.
- [Node's randomInt documentation](https://nodejs.org/download/release/v26.6.0/docs/api/crypto.html) specifies uniform range sampling. Online dice retain `randomInt(1,7)`; all browser dice, including timer rolls, use Web Crypto with rejection sampling.

## One rules engine, four adapters

| Playing mode | Dice and actions | Recovery |
| --- | --- | --- |
| Pass & play | Browser-generated die; shared validated command reducer | Current tab's session storage |
| Computer | Same die generator; bot chooses a legal piece | Current tab's session storage |
| Public matchmaking | Server-generated die; authenticated room member's intent | Persisted room snapshot and deadline |
| Private room | Same server engine, including computer seats | Persisted room snapshot and deadline |

`games/ludo/engine.ts` owns legal moves, captures, bonuses, turn order, placements, cancellation and snapshot validation. `controller.ts` turns timer/bot decisions into ordinary commands. No adapter implements its own Ludo rules. Rendering and animation timing remain outside the rules engine.

## State and command guarantees

- Each accepted roll or move advances the version exactly once. A command contains its actor and expected version. Wrong actors, stale commands, finished matches and illegal moves are rejected without mutation.
- Snapshots identify the ruleset and engine schema. Recovery validates player count, seat/identity uniqueness, phases, dice, piece ranges, rankings and active-player consistency. Unsupported future schemas are rejected; known legacy cross-board snapshots retain their existing migration.
- Inputs are not mutated. Command replay from a known snapshot and recorded dice produces the same final state.
- Each transition records actor, version and action kind. Moves also record the origin, destination, captured pieces and their prior steps, and bonus reason. These structured transitions are persisted alongside existing game-event descriptions. Older text-only records are not retroactively replayable.
- Network receipts are scoped to the player and request body. A duplicate returns its original committed version. Reusing an ID for a different action is rejected. The latest 256 receipts are retained; expected-version checks still reject older replays after eviction.
- One legal piece moves automatically after the dice presentation. Normal human decisions retain the one-minute limit. Timer callbacks check the room and state version before applying a command.
- Reconnection restores the current state, not missed client-side guesses. Server timestamps correct the displayed online countdown for a device clock offset. Restart recovery retains an existing deadline; an expired deadline runs one action, then schedules the next normally.
- Local/computer games save state and deadline in tab-scoped session storage. A refresh resumes that game; explicit Leave or Play Again clears it. Browser storage failure does not stop gameplay.

## Computer opponents

- Easy selects a legal piece randomly.
- Medium evaluates completion, progress, captures, safe squares and exposure to a capture.
- Hard adds a bounded chance search over all six possible next rolls and the next player's best evaluated reply. It neither reads nor predicts future random draws.
- Threat calculation excludes protected squares, home lanes, finished/resigned players, and opponents that must enter their own home lane before reaching the target. Multiple enemy pieces requiring the same die face count as one roll outcome.
- This is a practical heuristic, not a claim of optimal Ludo play. Search is bounded to keep six-player matches responsive on modest hardware.

## Validation

The regression suite includes complete seeded 2–6-player matches, command replay, immutable inputs, legal bot choices, captures and safe squares, exact finishes, third-six forfeiture, invalid snapshots, deadline recovery and receipt deduplication. WebSocket integration exercises public and private rooms, single-piece automatic movement, reconnect and match cleanup. Browser checks cover animations, local refresh recovery and responsive controls.

Six-player Ludo remains Bro Play's documented 60-cell ring variant; it is not presented as a universal traditional Ludo standard. Same-color stacks remain passable and capturable on unsafe cells, as published in the existing rules. New blockade or team variants require a different ruleset identifier and separate tests.
