# Bro Play design system

The interface uses charcoal black `#0b0c0e` and deep black `#08090b`, with progressively lighter neutral surfaces. Warm ivory is reserved for selected cards and the play board. Blue indicates actions. Coral, blue, gold, mint, violet, and amber identify board seats and tokens.

Global tokens and reusable controls live in `app/globals.css` and `components/ui.tsx`. The homepage uses `app/home.css`; the setup, waiting room, and arena use `app/game.css`; account screens use `app/account.css`. Headings and the brand use bundled Space Grotesk; body text uses bundled Manrope. Cards have restrained radii and clear borders. Focus rings, readable contrast, touch controls, and reduced-motion alternatives are part of the same system.

The board is the main visual focus. The physics die appears only during rolls. Its heavy WebGL and physics code is loaded lazily; low-memory and reduced-motion devices use a simpler CSS die.
