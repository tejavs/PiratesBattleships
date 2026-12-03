# itch.io release plan

Status as of 2026-12-02. ✅ = done. Game now: 8 battle ships + 5 race boats, Race Mode with power-ups, PROTOCOL 10.
Racer handling evened out 2026-12-02 (simulated laps within 0.7 s). Rider redesigns: deferred by choice (sketched options 1A–4B).

## Copyright status
- ✅ All One Piece names removed (ships, specials, files, ids, code, docs).
- ✅ Painted names on sails replaced (SOVEREIGN, MELODY, REQUIEM).
- Jolly rogers, the Queen's Melody face figurehead and the 3D ship shapes are still the originals, only recoloured
  (`tools/recolor_emblems.py`, originals in `ArtSource/emblems_original/`). Fine-ish for a free itch page
  (worst case: takedown); CrazyGames would likely reject. Keep it free, no "One Piece" in title/tags/screenshots.

## Phase 1 — Make the build work on itch ✅
- ✅ Source atlases moved from `Art/` to `ArtSource/` (dist 87 MB → 51 MB).
- ✅ `base: './'` in `vite.config.js`.
- ✅ `npm run build:itch` → `release/pirate-sim-itch.zip` (45 MB, index.html at the root; `tools/zip-dist.mjs`).
- ✅ Tested: unzipped into a subfolder, all 7 ships + Free Roam load; only `/__lan` 404s (Phase 3).

## Phase 2 — Shrink the download ✅
- ✅ `pirate_ship.glb` (18 MB, export output, unused) → `ArtSource/models/`.
- ✅ Abyss Diver: FBX 6.8 MB → meshopt GLB 0.77 MB (`GLTFLoader` has the meshopt decoder). FBX master in `ArtSource/models/`.
- ✅ Textures: PNG masters in `ArtSource/textures/`, game loads WebP from `Art/textures/` (26 MB → 3.6 MB).
- ✅ Loading screen with progress bar (`#loading` in index.html, `DefaultLoadingManager` in main.js).
- ✅ Result: zip 45 MB → 4.4 MB; loads in ~1.6 s locally.

## Phase 3 — Host the multiplayer server (code ✅, deploy = you)
- ✅ Client uses `VITE_WS_URL` (set in `.env.itch`, baked in by `npm run build:itch`), else same host.
- ✅ `server/protocol.js` PROTOCOL = 10 (10 = racer handling evened out, 3 = Iron Admiral + Bow Battery, 4 = race mode + Ember Skiff, 5 = Frost Cycle, 6 = Smoke Trike, 7 = Driftwood Dinghy, 8 = race power-ups, 9 = Coffin Boat): different builds get "reload the page" instead of joining. **Bump it** when an
  update changes messages/ship ids/damage rules, and deploy server + itch zip together.
- ✅ Server (`server/index.js`, `server/rooms.js`): origin allow-list (localhost, `*.itch.zone`, `*.itch.io`,
  `*.hwcdn.net`; env `ALLOWED_ORIGINS`), 12 connections per IP, 200 rooms, 200 msg/s per socket (floods cut off),
  64 KB max message, dead sockets dropped after 30 s, `/healthz`, rooms-only when there's no `dist/`.
- ✅ Lobby: no `/__lan` outside dev, itch text "send this code to your friends", 📋 Copy code button.
- ✅ `Dockerfile`, `.dockerignore`, `fly.toml` (1 always-on 256 MB machine, health check).
- ✅ Tested locally: origin/version/flood rules, host + join + battle start in two tabs.

### Deploy on Render ✅ LIVE: https://piratebattles.onrender.com (`.env.itch` points at `wss://piratebattles.onrender.com/ws`)
Tested 2026-12-03: `/healthz` ok (protocol 10); itch.io origin accepted, other sites/no origin → 403, old protocol → outdated;
the itch zip hosted a room + bot battle through it.

### Render setup (chosen 2026-12-03: free)
Free web service: no card; sleeps after ~15 min idle, first connect then waits up to a minute. The game copes:
`Net.connectPatiently` pokes `/healthz` to wake it and retries for 75 s, showing "⏳ Waking up the game server…".
1. Push the repo (with the latest `PirateSim/` from `E:\Games\Web\PirateSim`) to GitHub.
2. render.com → sign in with GitHub → New → **Web Service** → pick the repo.
3. Settings: **Root Directory** `PirateSim` · **Runtime/Language** Docker · **Instance type** Free ·
   **Health Check Path** `/healthz` (Advanced). No env vars needed (Render sets PORT; the server reads it).
4. Deploy, then open `https://<name>.onrender.com/healthz` → `{"ok":true,"protocol":10,...}`.
5. Put `VITE_WS_URL=wss://<name>.onrender.com/ws` in `.env.itch`, `npm run build:itch`, upload the zip.
Updates: pushing to GitHub redeploys the server automatically (auto-deploy); bump PROTOCOL when needed.

### Alternative: Fly.io (paid, always on)
1. `iwr https://fly.io/install.ps1 -useb | iex`, `fly auth signup`, add a card.
2. `fly launch --no-deploy --copy-config` (say no to databases), `fly deploy`, check `/healthz`.
3. `.env.itch` → `VITE_WS_URL=wss://<app>.fly.dev/ws`.

## Pre-launch polish (2026-12-03)
- ✅ Sound effects (`src/audio/Sfx.js`, K mutes everything).
- ✅ First-visit "How to play" card + ❔ menu button (`src/ui/HowToPlay.js`).
- ✅ Graphics quality Low/Medium/High/Auto on the main menu (`src/ui/Quality.js`).
- To do (you + a second computer): two-human LAN test of last ship standing, first-to-N and a race.

## Phase 4 — Fit the game to the itch page ✅ (2026-12-03)
- ✅ `src/ui/Embed.js`: Space/arrows/Page keys never scroll the itch page; "Click to keep playing" card when the
  game loses the keyboard mid-game (held keys released); ⛶ fullscreen button top-left.
- ✅ Public build: the settings panel starts collapsed ("⚙ Settings"); "Export ship .glb" and the Debug folder are dev-only.
- ✅ Resizing / pixel ratio handled by `ui/Quality.js` + the resize handler; How to play card covers first-time focus.
- ✅ Tested from the zip in a tall host page with a 1280×720 iframe: no missing files, keys don't scroll the page,
  focus card shows/hides, panel collapsed, no export/debug.
- itch settings to use: viewport 1280×720, "Fullscreen button" on, "Mobile friendly" off (keyboard only).

## Phase 5 — Copyright clean-up (names ✅, new riders to do)
- ✅ Ships, specials, files, sail lettering, emblem colours (2026-12-01).
- ✅ New boats' textures are neutral ("ADMIRAL" sail, generic flags); source sheets (which name the characters)
  stay in `ArtSource/` and aren't shipped.
- To do: the race riders follow specific characters closely. Change each one's 2–3 signature features:
  - Frost Cycle rider (beanie, curly black hair, round yellow glasses, long coat): closest copy.
  - Smoke Trike rider (white jacket with fur collar, grey slicked hair).
  - Driftwood Dinghy rower (straw sun hat on a young deckhand).
  - Coffin Boat duelist (huge black sword, throne boat).
- Optional: redraw the most recognisable jolly rogers (Golden Dawn, Red Tempest, Abyss Diver).

## Phase 6 — itch page + soft launch ✅ uploaded and tested on itch.io (2026-12-03)
- Kind HTML, upload zip, "played in browser", 1280×720, fullscreen button.
- Cover 630×500, screenshots/GIF, controls, tags (pirate, naval, multiplayer, 3D). No "One Piece".
- Restricted → test with friends → public.

## Phase 7 — After launch
- Server logs; every update = new zip + server redeploy together.

## Notes
- Texture tools now write PNG masters to `ArtSource/textures/`. After running any of them: `python tools/recolor_emblems.py` (if it was a build_*_textures script) then `python tools/optimize_textures.py` (makes the WebPs the game loads).
- Backup from before the renames: `%TEMP%\ps_backup_5b` (temporary folder; may be cleared).
