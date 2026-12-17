# Bro Play design system

The interface uses one set of decisions across the public site, game setup, lobby, and match. Components live in [`components/ui.tsx`](../components/ui.tsx); foundation styles and tokens live in [`app/globals.css`](../app/globals.css). Page composition lives in [`app/marketing.css`](../app/marketing.css) and [`app/game.css`](../app/game.css).

## Visual direction

Bro Play should feel like a real game night: confident, social, and a little playful. The board is the hero. Dark navy frames reduce glare, warm cream marks the physical play surface, and purple identifies actions. Coral, blue, gold, and mint retain their game meaning. Gradients and motion are restrained so the tokens and turn state stay clear.

Headings and the wordmark use **Space Grotesk** at its real 700 weight for a distinct, compact game identity. Body copy, buttons, labels, and chat use **Manrope** for clarity at small sizes. Both variable fonts are bundled and self-hosted through `next/font/local`; the browser makes no runtime font request to Google. Room codes and countdowns use tabular numerals. The fallback stack includes Nirmala UI for future Hindi and Bengali text.

## Global primitives

| Component | Purpose |
| --- | --- |
| `Brand` | One logo and wordmark across public and game screens |
| `Button`, `ButtonLink` | Primary, secondary, and quiet actions with shared size and states |
| `Eyebrow`, `SectionHeading` | Section hierarchy and editorial rhythm |
| `Badge` | Compact status with color and text together |
| `ModeCard`, `GameCard` | Reusable navigation and catalog tiles |
| `Field`, `TextInput`, `SelectInput` | Consistent labels, inputs, hints, and focus states |
| `PlayerAvatar` | Stable player identity treatment |
| `DiceFace` | One dice visual used by the site and match UI |

Game-specific presentation is split into [`GameSetup`](../components/game/GameSetup.tsx), [`RoomLobby`](../components/game/RoomLobby.tsx), and [`MatchView`](../components/game/MatchView.tsx). They consume shared primitives and leave game rules in [`lib/ludo.ts`](../lib/ludo.ts).

## Interaction rules

- Primary actions are visually strongest and appear once per decision area.
- Mode and player-count controls show selected state with both fill and border; they expose `aria-pressed`.
- Touch controls target at least 44 px. Legal tokens also have separate token buttons below the board for small screens and keyboard use.
- The current turn uses name, status text, and accent treatment; color alone never carries it.
- The mobile chat opens as a sheet. The board and dice controls remain the main path through a match.
- Reduced-motion preferences disable decorative transitions.
- Coming-soon games have no action affordance or dead link.

## Responsive layout

The public header and marketing grids reflow below 800 px; game controls and room information reflow below 600 px. The board remains square at every size. At 950 px and below, chat moves into a sheet. The site uses a 320 px minimum supported viewport and avoids fixed-width page content.

Visual browser inspection was unavailable in this development session, so the responsive CSS still needs physical-device and screenshot review before public launch.
