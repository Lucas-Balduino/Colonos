# Colonos — Ilha das Lanternas

Fan game of Catan's base rules in pixel art. Vite + React 19 + TypeScript + Tailwind v4 + PixiJS v8 (`@pixi/react`). Room server on `ws`.

## Commands

- `npm run dev` — client on 43123, room server on 43124 (Vite proxies `/ws`).
- `npm run check` — typecheck, lint, tests, build. Must stay green.
- `npm run sim -- 50` — 50 bot-only games with rule invariants; prints median rounds and trades.
- `npm run art` — redraws the HUD icons, cards and dice (painted with the piece modeler, no outlines), the board pieces (houses, cities and their two frames, ghosts, number token, pier, boat, road tiles from `src/art/pieces.ts`), the sea tile and the lobby poster (`scripts/art/`, seeded). Pass a folder to also get zoomed contact sheets. It never touches `robber-0/1.png`.
- Dev scenes: `/?cena=fundacao|turno|construir|ladrao-dois-vizinhos|cartas|porto|troca|descarte|fim`.

## Testar no celular

Phone and computer on the same Wi-Fi or router:

1. `npm run build`, then `npm start`: page and `/ws` together on 43123, the build to judge speed with. `npm run dev` also answers on the network (Vite listens on every address and proxies `/ws`), but it is slower and is the one with `?cena=`.
2. Find the LAN address on Windows with `ipconfig`: "Endereço IPv4" of the Ethernet or Wi-Fi adapter, usually `192.168.x.x`. Vite also prints it as "Network"; skip VPN and virtual adapters.
3. On the phone open `http://<address>:43123`. If it does not load, allow Node.js in the Windows firewall for the current network profile.

Room links copy the address in the browser, so whoever creates a room must open the game by the LAN address, not `localhost`. The user's checklist is `docs/teste-celular.md`. `COLONOS_PORT` and `WS_PORT` move the two dev servers, to run a second checkout.

## Vercel (solo only)

`vercel.json` builds the static client with `VITE_ONLINE=0`, which hides the web rooms (`src/client/online.ts`): rooms live in one server's memory, so online play needs an always-on host running `npm start`. Pushes to `main` publish to https://colonos-swart.vercel.app.

## Layout

- `src/core` — pure rules. `reduce(state, action)` validates shape (`validate.ts`) then rules. Never trust actions: they arrive as raw JSON from the server.
- `src/ai/bot.ts` — deterministic heuristic bots (no `Math.random`). Goal planning, expansion search, trades, all dev cards.
- `src/art` — pure procedural pixel art (island painter, props, `sculpt.ts` piece modeler, pieces, palette), shared by the client and `scripts/art.ts`.
- `src/client` — `BoardView.tsx` (Pixi board), `Hud.tsx` (tray: scrolling middle + fixed bottom band), `GameScreen.tsx` (layout, mobile bar), `TopStrip.tsx` (phone scoreboard).
- `src/server/rooms.ts` — in-memory rooms (`createRoomServer`, tested with real sockets in `tests/rooms.test.ts`). A seat belongs to its token: reloads and drops rejoin the same seat; after 60 s away a bot plays the seat until the person returns. A connected person someone else is waiting on gets a turn clock (90 s, 45 s for discard and robber, warning at 20 s); on expiry a bot plays that turn or decision, and after 3 in a row the bot keeps the seat until they act or press "Voltar a jogar". No clock when no other person is waiting (solo, hotseat, one human with bots). `COLONOS_TURN_S=12 npm run dev` shortens it to try out. `index.ts` only serves files; in dev it ignores `PORT` (that belongs to Vite).
- `src/client/NetMatch.tsx` + `useNetGame.ts` — online room: waiting room, table, ranking. The seat is kept per tab in `sessionStorage` (auto-resume on reload via `?sala=CODE`) and in `localStorage` for the lobby's "Voltar à sala" button.

## Decisions

- Trades: a responder `ACCEPT_TRADE`s; only the offerer closes with `CONFIRM_TRADE { with }`.
- Dev cards may be played before the roll (official rule). `freeRoads` remembers `after`.
- Ports are spread evenly around the coast; random maps never put 6/8 side by side.
- Roads are drawn as planks in the owner's color. Build targets: parchment dashes (roads) and rings (intersections).
- Camera frames the land plus docks, not the sea. On an upright phone the width binds, so it frames the land plus the dock plaques that reach past its west and east coasts (`sideFrame`), not a dock band all around.
- On a phone a thin strip on top (`TopStrip.tsx`) always shows whose turn it is, the last roll and everyone's points (yours with the hidden +N); the rest lives in the "Mesa" sheet.
- The island is one painted world, not tiles: `src/art/world.ts` paints it per map in Web Workers (`useIslandArt`), 2 texels per world pixel. Biome borders wobble and blend, the coast has its own outline (it only grows past the hexes, so coastal corners stay on land), earth strata show under the south shore, and trees or peaks may lean over neighbors. Props keep clear of the token, corners and road lines. Panels and buttons are blocks with a band of earth under them (`.wood-panel`, `.pixel-btn`).
- Mount the board with `PixiStage`, never a bare `<Application>`: @pixi/react puts its first, empty frame back when Pixi starts last (slow first visit).
- Icons are 16 px, cards 24x34 and dice 18x18 at native size: show them only at 1x or 2x so pixels stay crisp.
- **The robber (`robber-0/1.png`) is the style reference for the whole game** and is never regenerated. Everything on the board follows it: one texel per world pixel, painted large and averaged down (so nearly every pixel is its own color), volume lit from the upper left, hard edges with no outline, muted earth colors, warm lantern glows, and a two-frame idle on the robber's beat (`useIdleBeat`). Pieces are modeled as small 2:1 volumes in `src/art/sculpt.ts`; frame two is `name-1.png`.
- The paint is the slowest wait, so it is shared: `src/client/island-paint.ts` splits the ground pass into bands over 1 to 4 workers, and the lobby starts the likely map early (the saved match's, then the chosen one, whose seed is drawn when the lobby opens). If workers fail or go silent, the page paints by itself. `tests/island-paint.test.ts` pins the pixels by hash: a speed-up must not change them.
- The island is painted at 2 texels per world pixel with smooth tones (`tone`, not ordered dither), then downsampled to one and graded (`grade`: cooler violet shadows, warmer lights, per-pixel grain).
- The table plays a soft sea ambience (WebAudio noise plus distant gulls) that starts on the first tap; the speaker button over the zoom controls mutes all sound and is remembered (`colonos-mute`).
- Each player's longest road is in the public view (`roadLength`) and shown in the player list.

## Copy

Interface text in Brazilian Portuguese, no em dashes. Code and comments in English.

`docs/nuvem/` and `HANDOFF.md` are the previous (Grok) run's notes: history, not binding.
