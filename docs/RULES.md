# Classic Ludo rules, version 1

This release uses the frozen `broplay-classic-v1` ruleset for local, computer, public and private matches. Engine schema version 2 strengthens validation and recovery without changing these board rules.

- Two to four players use a 52-square cross board. Five or six use a dedicated 60-square ring and six separate bases. Every seat has five home-lane squares and one finish position.
- Each player has four tokens. A six brings a token out of base onto its start square. A token must use the exact roll to reach the finish.
- A six, capture, or home arrival grants another roll. Three consecutive sixes forfeit the turn. A six with no legal move still grants another roll.
- Start squares and designated star squares are safe. Opposing tokens on safe squares coexist and cannot be captured. Landing on an unsafe square captures opposing tokens there and returns them to base.
- Same-color tokens may share a square. Blockades and passing restrictions are not part of version 1. On unsafe squares, a landing token captures all opposing tokens present. This variation is explicit because Ludo variants differ.
- If a roll has no legal move, play passes to the next active player (except a six, as above). If exactly one token can move, it moves automatically after the dice settles. Otherwise players have 60 seconds per roll or move. When time runs out, the game rolls or moves the first legal token. The server controls online deadlines, including when a browser disconnects. Recovery preserves the remaining time.
- Leaving a match ends it for everyone and returns them to Home. An unfinished match ends without placements.
- Once all four tokens finish, that player is ranked and skipped. The last remaining player receives the final place. There are no ties.
- Online dice use Node's cryptographic `randomInt`. The browser sends `roll` and `move` intentions with a unique action ID and expected match version. The server rejects stale, duplicate, illegal, and out-of-turn actions.

The board data and rules are in [games/ludo/engine.ts](../games/ludo/engine.ts), with the compatibility export in [lib/ludo.ts](../lib/ludo.ts). Rendered coordinates are in [components/LudoBoard.tsx](../components/LudoBoard.tsx). See the [engine review](LUDO_ENGINE.md) for research, bot design, recovery and test coverage. Future ruleset variants must use explicit identifiers stored with each match.
