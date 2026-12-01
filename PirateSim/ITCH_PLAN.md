# itch.io release plan

Status as of 2026-12-01. ✅ = done.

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
- ✅ `server/protocol.js` PROTOCOL = 2: different builds get "reload the page" instead of joining. **Bump it** when an
  update changes messages/ship ids/damage rules, and deploy server + itch zip together.
- ✅ Server (`server/index.js`, `server/rooms.js`): origin allow-list (localhost, `*.itch.zone`, `*.itch.io`,
  `*.hwcdn.net`; env `ALLOWED_ORIGINS`), 12 connections per IP, 200 rooms, 200 msg/s per socket (floods cut off),
  64 KB max message, dead sockets dropped after 30 s, `/healthz`, rooms-only when there's no `dist/`.
- ✅ Lobby: no `/__lan` outside dev, itch text "send this code to your friends", 📋 Copy code button.
- ✅ `Dockerfile`, `.dockerignore`, `fly.toml` (1 always-on 256 MB machine, health check).
- ✅ Tested locally: origin/version/flood rules, host + join + battle start in two tabs.

### Deploy steps (need your Fly.io account)
1. Install flyctl: `powershell -Command "iwr https://fly.io/install.ps1 -useb | iex"`, then `fly auth signup` / `fly auth login`.
2. In the project folder: `fly launch --no-deploy --copy-config` (keeps fly.toml; pick a name if `piratesim-rooms` is taken).
3. `fly deploy`. Check `https://<app>.fly.dev/healthz` shows `{"ok":true,...}`.
4. If the app name changed, edit `.env.itch` → `VITE_WS_URL=wss://<app>.fly.dev/ws`.
5. `npm run build:itch`, upload `release/pirate-sim-itch.zip` to a Restricted itch page, host + join from two networks.
Cost: one shared-cpu 256 MB machine running all the time is a few US$ a month (check Fly's current pricing).

## Phase 4 — Fit the game to the itch page (few h)
- Resize/DPR handling, fullscreen button, "click to play" overlay for focus/pointer lock.
- Hide dev-only tools (GLB export, full settings panel) in the public build.
- Done when: plays well at 1280×720 and fullscreen in Chrome + Firefox.

## Phase 5 — Copyright clean-up ✅
- Optional extra: redraw the 2–3 most recognisable jolly rogers (Golden Dawn, Red Tempest, Abyss Diver).

## Phase 6 — itch page + soft launch (few h)
- Kind HTML, upload zip, "played in browser", 1280×720, fullscreen button.
- Cover 630×500, screenshots/GIF, controls, tags (pirate, naval, multiplayer, 3D). No "One Piece".
- Restricted → test with friends → public.

## Phase 7 — After launch
- Server logs; every update = new zip + server redeploy together.

## Notes
- Texture tools now write PNG masters to `ArtSource/textures/`. After running any of them: `python tools/recolor_emblems.py` (if it was a build_*_textures script) then `python tools/optimize_textures.py` (makes the WebPs the game loads).
- Backup from before the renames: `%TEMP%\ps_backup_5b` (temporary folder; may be cleared).
