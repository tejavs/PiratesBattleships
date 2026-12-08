# PirateSim – Developer Guide

A working guide for picking the project back up: how it runs, how the pieces fit, and the
recipes for the things you'll most likely do next (new ship, new special attack, new textures,
multiplayer messages, bots). The player-facing docs (controls, modes, ship list) are in `README.md`.

**State of the game (1 Dec 2026):**
- **Ships:** eight playable ships (Red Tempest, Golden Dawn, Crimson Sovereign, Iron Admiral, Serpent's Kiss, Queen's Melody, Black Requiem, Abyss Diver sub). Each has its own G and/or V special (the Abyss Diver also dives and fires torpedoes). Every damaging V special now does at least 15% (Aura, Soul Siphon, Black Hole, Tide Grip at 15%; Sunfire 50%, bow cannon 30%, Bow Battery 12% a shell × 3); Love Beam does none (petrify). Ships collide and can ram; hulls regenerate (crew repairs).
- **Modes:** free roam with weather presets and a sea monster, plus multiplayer battles.
- **Free-roam islands (§5b):** Bubble Archipelago, Giant's Garden and Canal City. Dock with Enter, go ashore with E, walk with WASD, X for a quick exit to the helm. The Bubble Archipelago has root bridges, bubble bikes and rideable park rides; Giant's Garden has the giants' duel, the Hourly Volcano, a lake, Wax Sculptor's house and the candle cake with three wax-coated captives. Canal City is a canal city behind a great waterfall wall, climbing a cone of houses to the Great Fountain on its summit drum, with seahorses that swim the canals and a water ramp, Grand Shipyard and Dock 1, Tide Station's tide train loop, Scrapper's House and Scrap Island.
- **Battles:** up to 8 ships (players + bots), with *Last ship standing* (lives) or *First to N sinkings*.
- **Races:** a separate menu (Race Mode) and lobby; one-man ships only (`racer: true`; `RACE_SHIPS` / `BATTLE_SHIPS` in `shipTypes.js`, `RACE_SHIPS` in `server/rooms.js`). Buoy-lane tracks (`RaceCourse.js`: `TRACKS` + seeded random), laps, minimap.
- **Frost Cycle** (`frost`): ice bicycle racer (`ship/frost/`: bike in `buildFrost.js`, IK-posed rider in `rider.js`, world-space ice road in `iceTrail.js`); V = Frost Sprint (FlameBoost with `def.boostName` + `parts.onBoost`). Bots alternate the racers (`raceBotShip`).
- **Smoke Trike** (`trike`): amphibious military trike racer (`ship/trike/`: trike in `buildTrike.js`, IK rider in `rider.js` reusing `frost/rider.js`'s `solve`/`aim`, world-space smoke + spray in `smokeFx.js`); V = Smoke Screen (FlameBoost with `boostName`; `parts.onBoost` drops a smoke wall).
- **Race lane reset** (`Race.#watchLane`): off the lane by `RACE_OFF_LIMIT` (6 m) or heading against the course tangent (dot < -0.35, after the first gate) for `RESET_AFTER` (3 s) moves our racer to `RaceCourse.resetPoint(passed, pos)`: the centre line nearest to us, clamped between the last gate passed and 14 m short of the next (no gate skipping). Bots aren't reset (they steer by `aimPoint`).
- **Race power-ups** (`game/RacePowerUps.js`, owned by `Race`): golden orbs between the gates give one attack per pickup, by boat (`attackOf`: trike smoke, skiff flame, dinghy punch, frost freeze, raft slash). Space/E throws it at the nearest racer ahead. Synced with `fx` kind `pu` {a, target}; the target's driver applies the hit (`controller.stun` with `frozenBy = 'pu'`, which is not sent as stone/aura; `slowOf()` feeds `trackFactor` for frozen sea and smoked bots).
- **Coffin Boat** (`raft`): throne-boat racer (`ship/raft/`: boat, sail, candles + embers in `buildRaft.js`, IK rider in `rider.js`; bow wave reuses `dinghy/sprayFx.js`). Layout follows the reference sheet: throne just in front of the mast (`TZ`/`MZ`), sail above the rider, two bow-corner candles, flared gold horns on the mast top and yard ends, a low rail aft. The great sword is `makeSword()` in `rider.js` (one on his back, one in his hand shown only while swinging). V = Ghost Wind; race attack Phantom Slash (`slash`): `RacePowerUps.#launch` calls `ship.parts.onAttack?.(kind)`, which starts the rider's draw-and-cut (`SWING` 0.75 s, right-hand key poses), and the slash projectile waits `SLASH_DELAY` (0.36 s) so it leaves on the down-stroke. Any boat can implement `parts.onAttack` to animate its own attack.
- **Driftwood Dinghy** (`dinghy`): rowing-boat racer (`ship/dinghy/`: boat + oar stroke cycle in `buildDinghy.js`, IK rower in `rower.js`, splashes + bow wave in `sprayFx.js`). The boat sits `LIFT` above the waterline so the sea surface does not cover its interior. V = Oar Rush (FlameBoost with `boostName`).
- **Ember Skiff** (`skiff`): one-man racing skiff, engine-driven (`racer: true` + `handling` overrides on the controller), V = Flame Boost. Built at `K` = 0.62 round a full-size captain; shader exhaust in `skiff/exhaust.js`.

---

## 1. Quick start

```powershell
npm install
npm run dev          # http://localhost:5173 (also on your LAN: http://<your-ip>:5173)
```

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server + multiplayer rooms on `ws://<host>:5173/ws` + dev-only endpoints |
| `npm run build` | Production build into `dist/` (also a quick "does it compile" check) |
| `npm start` | Standalone server: rooms on `/ws` + `/healthz`, and serves `dist/` when it exists (`PORT` env, default 8080) |
| `npm run build:itch` | itch.io build (`--mode itch`, reads `.env.itch` → `VITE_WS_URL`) zipped to `release/pirate-sim-itch.zip` |
| `npm run textures` | Regenerates the procedural ocean/ship textures (`tools/gen_textures.py`) |
| `python tools/build_<ship>_textures.py` | Re-cuts a ship's PNG textures from its atlas in `ArtSource/<ship>/` |
| `python tools/recolor_emblems.py` | Recolours the flags/sail emblems (run after any `build_*_textures.py`) |
| `python tools/optimize_textures.py` | PNG masters (`ArtSource/textures/`) → WebP the game loads (`Art/textures/`). Run after any texture tool |
| `fly deploy` | Deploy the room server to Fly.io (`Dockerfile`, `fly.toml`; see ITCH_PLAN.md) |

Python tools need `numpy` + `Pillow`.

**Stack:** three.js r187, Vite 8, lil-gui (debug panel), ws (rooms). No framework, plain ES modules.

---

## 2. Conventions (read this first)

- **Units:** metres, seconds, radians.
- **World:** Y up; the sea surface is around y = 0 and moves with the waves.
- **Ship-local frame:** **+Z = bow**, **+X = port**, waterline at **y = 0**.
- **Hull stations:** `s = z / halfLength`, from -1 (stern) to +1 (bow).
- **`PirateShip` is two groups:**
  - The **root** (`ship`) carries position and heading (`rotation.y`).
  - **`ship.body`** carries bob, pitch, roll, sinking and dive pitch.
  - Attach anything that must not heel (serpents, name tags) to the root. Attach hull parts to `body`.
- **Game time:**
  - Free roam: a local clock.
  - Multiplayer: `mp.gameTime()`, derived from the server-synced clock `net.now()`, so waves match on every client.
- **`Object3D.lookAt` takes world coordinates.** For local-frame orientation, use `Matrix4.lookAt(eye, target, up)` and `quaternion.setFromRotationMatrix`. The serpent heads do this.
- **Shared materials are cached per module** (`create<Ship>Materials` returns a singleton), so don't mutate them per ship. The petrify effect clones them instead (`stoneMaterial` in `PirateShip.js`).

---

## 3. Project map

```
index.html            HUD markup (health, ship HUD rows, help lines, overlays)
vite.config.js        publicDir = Art/, base './' (works from a subfolder), dev plugins: /__save-model, /__lan, /ws rooms
server/
  rooms.js            room codes, lobby, 8-ship cap, bots, relay of game messages, sunk/score/eliminations
  index.js            standalone server: ws rooms (origin allow-list, per-IP cap), /healthz, static dist/
  protocol.js         PROTOCOL number shared by client + server
src/
  main.js             creates everything, wires callbacks, main loop, mode switching
  ocean/              WaveField (Gerstner, CPU+GPU), Ocean mesh + shaders
  sky/                sky dome + shared sky GLSL (also used for water reflections)
  controls/CameraRig  follow / orbit / fly cameras
  fx/Effects.js       pooled sprite particles + all projectiles (balls, torpedoes, hearts, big balls)
  fx/ShipSong.js      ships with `shipSong` (Queen's Melody) sing: lyric bubbles, music-note sprites, WebAudio "ship ship" voice. `noteMaterials()` is shared with Soul Siphon's note volley (clone a material before changing `rotation`/`opacity`)
  weather/            Storm (presets, lightning strikes), Rain, Lightning, StormAudio, presets.js
  creatures/          FishStorm (fish rain, monster scheduling, hit tests), SeaMonster (eel), fish models
  ship/
    shipTypes.js      SHIP_TYPES registry + model loading (GLB/FBX)
    PirateShip.js     the ship object: setType(), buoyancy, damage, petrify, animation
    ShipController.js sailing/sub physics, input, broadside fire, aim assist hook ({ ai: true } for bots). Handling knobs in `params`: `turnRate` 19 deg/s, `rudderSpeed` 85, `turnResponse` 2.4, `turnDrag` 0.22 (speed lost hard over), `accel` 0.6 / `decel` 0.38; steerage floor 0.4; in irons keeps 45% drive
    loft.js parts.js mergeStatic.js   procedural building blocks
    dawn/ sovereign/ viper/ melody/ requiem/ warden/ skiff/   <shape, materials, builder> per procedural ship (skiff/ also has captain.js, exhaust.js; frost/ has rider.js, iceTrail.js; trike/ has rider.js, smokeFx.js; dinghy/ has rower.js, sprayFx.js; raft/ has rider.js)
    melody/melodyBow.js   3D queen head figurehead, crowns, candy cane, sweet sticks (canvas-striped textures)
    requiem/requiemBow.js 3D horned skull figurehead with katanas, collar arcs; `taperTube()` (tube with a varying radius)
    serpents.js       Serpent's Kiss's standing serpents
    StormLeap.js SnakeFire.js LoveBeam.js SunfireCannon.js BowCannon.js BowBattery.js FlameBoost.js DreadAura.js SoulSiphon.js BlackHole.js TideGrip.js   ship specials
    CrewRepair.js     passive hull regen: waits `delay` s after the last health loss, then +`rate`%/s (REPAIR_RATES)
    ShipCollisions.js ship-vs-ship: capsule hulls, push apart, speed/yaw response, ram damage (cause 'ram'); `statics()` pushes owned ships off island circles
  world/              free-roam islands (see §5b): World.js, Docking.js, canvasTex.js, sabaody/, littlegarden/, water7/
  crew/               Pirate.js (the helm / on-foot pirate), OnFoot.js (walking, bikes, rides, X quick exit)
  game/
    Multiplayer.js    battle logic: remotes, hits, sinking, respawn, elimination/spectating, fx relay, monster sync, bot hooks
    RemoteShip.js     interpolated other player's ship + name tag
    BotShip.js        host-simulated computer ship (extends RemoteShip): AI, physics, broadcasts as the bot
  net/Net.js          websocket client, server clock sync
  audio/Sfx.js        sound effects: `sfx.play(name, worldPos?)`, synthesized recipes, distance + pan, K mute
  ui/HowToPlay.js     first-visit controls card (`pirate.seenHelp`)
  ui/Embed.js         iframe helpers: no scroll keys, focus-lost card, fullscreen button
  ui/Quality.js       graphics quality: pixel ratio, ocean grid, rain; Auto drops a level under ~40 fps
  ui/                 Menu (title/lobby/pause/scoreboard/results, sunk screen + spectate bar), ShipHud, lil-gui debug panel
tools/                Python texture cutters/generators, recolor_emblems.py, optimize_textures.py, zip-dist.mjs
Art/                  served as the web root (shipped): models/ (meshopt GLB), textures/ (WebP)
ArtSource/            not shipped: reference atlases, PNG texture masters, emblems_original/, model masters
Dockerfile, fly.toml  room-server hosting;  .env.itch  VITE_WS_URL for the itch build;  ITCH_PLAN.md  release plan
```

---

## 4. The frame loop (`src/main.js`)

Order matters, because later systems read what earlier ones wrote:

1. `controller.update` (input to speed, heading, sails, depth; moves the ship root).
2. `ship.update(dt, time, waves)` (buoyancy, body motion, wheels, serpents, sails, flags, recoil).
3. `mp.update`:
   - updates remote ships, and **runs the bots** when you're the host
   - sends state at about 15 Hz
   - handles sinking, respawn and spectating
   - schedules sea beasts (host)
4. Camera (menu orbit, or `rig.update`).
5. `ocean` and `sky` updates.
6. `effects.update` (particles and projectiles; hit tests happen here).
7. `storm`, `fish`, then the specials: `burst`, `snakeFire`, `loveBeam`, `sunfire`, `bowCannon`, `battery`, `aura`, `soul`.
8. `shipHud.update`, `menu.updateBattle()` (sunk screen / spectate bar; re-renders only when its key changes), then render.

`resetShip()` (free roam respawn/repair) and `Multiplayer.respawn()` must reset every special.
**When you add a special, add it to both.**

Debug globals on `window`:

- Core: `scene camera waves ocean sky`
- Ship and play: `ship controller effects rig storm fish`
- Multiplayer and UI: `net mp menu game`. Also handy: `mp.room`, `mp.remotes`, `mp.bots`, `mp.settings`, `mp.aliveCount`.
- Specials: `burst snakeFire loveBeam sunfire bowCannon battery aura blackHole room soul`; ambient fx: `shipSong`; regen: `repair`; ship collisions: `collisions` (`collisions.params`)
- Islands: `world` (`world.islands[0]` Bubble Archipelago, `[1]` Giant's Garden, `[2]` Canal City: `.train`, `.fountain`), `pirate`, `docking`, `onFoot`

---

## 5. Ships

### 5.1 Registry: `src/ship/shipTypes.js`

**Names vs ids.** The ships were renamed for display; their ids, code folders, texture folders and art
folders kept the old names, so saved settings, lobbies and bots are unaffected. When you see an old name
in a path or identifier, this is the ship:

| Display name | `id` / code folder | Art / texture folder | Cutter |
|---|---|---|---|
| Red Tempest | `tempest` (built in `PirateShip.js`) | `ArtSource/tempest`, `textures/tempest` | `build_tempest_textures.py` |
| Golden Dawn | `dawn` / `ship/dawn/` | `ArtSource/dawn`, `textures/dawn` | `build_dawn_textures.py` |
| Crimson Sovereign | `sovereign` / `ship/sovereign/` | `ArtSource/sovereign`, `textures/sovereign` | `build_sovereign_textures.py` |
| Iron Admiral | `warden` / `ship/warden/` | `ArtSource/warden` (`atlas.png`: blueprint + texture pack), `textures/warden` | `build_warden_textures.py` |
| Ember Skiff | `skiff` / `ship/skiff/` | `ArtSource/skiff` (`atlas.png`), `textures/skiff` (the flag is drawn by the cutter, not cut from the atlas) | `build_skiff_textures.py` |
| Coffin Boat | `raft` / `ship/raft/` | `ArtSource/raft` (`atlas.png`: boat + round swatches; the rider is built in code), `textures/raft` | `build_raft_textures.py` |
| Driftwood Dinghy | `dinghy` / `ship/dinghy/` | `ArtSource/dinghy` (`atlas.png`: boat + round swatches; the rower is built in code), `textures/dinghy` | `build_dinghy_textures.py` |
| Smoke Trike | `trike` / `ship/trike/` | `ArtSource/trike` (`atlas.png`: trike + swatches; the rider is built in code), `textures/trike` | `build_trike_textures.py` |
| Frost Cycle | `frost` / `ship/frost/` | `ArtSource/frost` (`atlas.png`: bike + ice reference; the rider is built in code, not from the sheet), `textures/frost` | `build_frost_textures.py` |
| Serpent's Kiss | `viper` / `ship/viper/` | `ArtSource/viper`, `textures/viper` | `build_viper_textures.py` |
| Queen's Melody | `melody` / `ship/melody/` | `ArtSource/melody`, `textures/melody` | `build_melody_textures.py` |
| Black Requiem | `requiem` / `ship/requiem/` | `ArtSource/requiem`, `textures/requiem` | `build_requiem_textures.py` |
| Abyss Diver | `abyss` (model `Art/models/abyss_diver.fbx`) | `ArtSource/abyss`, `textures/abyss` | `build_abyss_textures.py` |

Code comments still use the old names in places. To rename a ship again, change only its `name` (and
its `blurb`) in `SHIP_TYPES`; never its `id`.

Each entry in `SHIP_TYPES` has these fields:

| Field | Meaning |
|---|---|
| `id`, `name`, `blurb` | Identity; the blurb is shown in the ship picker |
| `kind` | `'procedural'` (built in code) or `'model'` (GLB/FBX in `Art/models`) |
| `builder` | For procedural ships: `'dawn'`, `'sovereign'`, `'warden'`, `'skiff'`, `'frost'`, `'trike'`, `'dinghy'`, `'raft'`, `'viper'`, `'melody'`, `'requiem'`; omitted = Red Tempest |
| Ability flags | `stormLeap`, `snakeFire`, `heartBeam`, `sunfireCannon`, `bowCannon`, `bowBattery`, `flameBoost`, `frostSprint` (+ `boostName`), `dreadAura`, `soulSiphon`, `blackHole`, `tideGrip`, `submarine`, `serpents`; ambient: `shipSong` |
| Model only | `file`, `node`, `bow` (`'+x'`, `'+z'`…), `length`, `waterline` (fraction of height), `cannonsPerSide`, `flag`, `paddleWheels` |

### 5.2 What every ship must provide

`ship.setType(id)` clears the body and calls the builder. The builder must fill in:

- **`ship.hull`**: `{ halfLength, beam, height, halfWidth(s, y), floor(s), gunwale(s) }`. It's used by:
  - buoyancy
  - multiplayer hit tests (`#inside`)
  - fish landing on deck
  - the serpents
  - name-tag height
- **`ship.parts`**:
  - `sails: [{ rig, mesh }]`, `braces: [Group]` (the yards that turn with the sail trim)
  - `flags: [{ pivot, mesh }]`, `mastheads: [Object3D]` (lightning targets)
  - `cannons: { port: [], starboard: [] }`: cannon groups with `userData { side, index, recoil, carriage }`
  - `wheel`, `rudder`, `lanterns`
  - Optional:
    - `mouths` (serpent heads)
    - `paddleWheels`, plus `ship.wheelRadius`
    - `sunfire: { barrel, muzzle, retracted, extended, jaw, jawOpen }`
    - `bowCannon: { group, base, axis, muzzle, kick }`
    - `bowBattery: [{ group, base, muzzle, kick }]` (three guns, starboard → port)

Anything that moves must go in the **`dynamic` set passed to `mergeStatic(body, dynamic)`**.
Everything else gets merged into a few big meshes per material (about 20–30 draw calls per ship).

### 5.3 Adding a procedural ship (recipe)

Copy the `sovereign/` or `viper/` folder as a template.

1. **Shape** (`<ship>Shape.js`):
   - Write `HL`, `halfBeam(s)`, `keelDepth(s)`, `mainDeck(s)`, `raise(s)`, `gunwale(s)`, `floorAt(s)` and `halfWidth(s, y)`.
   - Export a `*_SHAPE` object for `makeLoft` and a `*_HULL` object for `ship.hull`.
2. **Materials** (`<ship>Materials.js`):
   - Use a cached singleton that loads `textures/<ship>/*.png`.
   - The `tex(file, wrap, repeat)` helper re-flags clones once the image loads. Keep that: shared texture clones otherwise never upload.
3. **Builder** (`build<Ship>.js`): `const L = makeLoft(SHAPE)` gives you:
   - `L.hull({ tileU, tileV, colorAt })`: the hull shell, with vertex colours for tints.
   - `L.band(y0(s), y1(s), tileMetres, sFrom, sTo)`: painted bands hugging the hull (window galleries, wales).
   - `L.deck(s0, s1, yOf, steps, tile)` and `L.bulkhead(s, y0, y1, uvTile)`.
   - `L.onHull(s, y, side, out)`: `{ pos, yaw }` for placing medallions, gunports and cannons on the skin.
   - From `parts.js`: `squareSail`, `createFlag`, `createCannon`, `createWheel`, `createLantern`, `createBarrel`, `spar`, `RopeBuilder` (with `.ratlines`).
4. **Register it:**
   - Import it in `PirateShip.js` and add `else if (def.builder === '<id>') build<Ship>(this);`.
   - Add the entry to `SHIP_TYPES`.
5. **Update docs:** add the ship to the README.

### 5.4 Adding a model ship (GLB/FBX)

1. Put the file in `Art/models/`.
2. Add a `kind: 'model'` entry and tune `bow`, `length` and `waterline` until it sits right.
3. `loadShipModels` normalises the orientation and scale, then measures the hull by raycasting, so `ship.hull` comes for free.
4. Paddle wheels can be cut out of a single mesh with the `paddleWheels` field (`splitPaddleWheels` in `shipTypes.js`). Each entry gives `center`, `radius` and `minAbsZ` in model units.

---

## 5b. Free-roam islands (`src/world/`)

`World` (`world/World.js`) builds the islands for free roam (`new Sabaody(...)`, `new LittleGarden()`)
and is what the rest of the game talks to: `update`, `setActive`, `colliders()` (ship statics),
`heightAt(x, z)` (ground height or `null` for water), `waterLevel(x, z)` (swim height, `null` on
land), `placeAt` (place-name toasts), `nearest`,
`applyQuality`, and `onEvent(kind, text, pos, strength, island)` (main.js turns `erupt`/`clash` into
toasts and camera shake).

**An island object provides:** `name`, `radius`, `center` (Vector2), `group`, `update(dt, time)`,
`colliders` `[{x,z,r}]` (circles that push the ship off, no damage; `ShipCollisions.statics()`),
`heightAt(x, z)` (`null` = water), `placeAt`, `docks` `[{ name, pierStart, pierEnd, side, deckY,
width }]`, `rides`, `bikeSpots`, `solids` `[{x,z,r}]` (blockers for walking), `labels`
`[{ name, x, z, r }]` and `onEvent`. Add a new island by writing a class with these fields and
adding it in `World`.

**Docking** (`world/Docking.js`): states `sea` → `docking` (a short glide onto the berth) →
`moored`. `berth(dock)` gives the mooring spot; `blocked()` (main.js: while on foot) and `paused()`
gate it. While moored the controller is disabled (the crew has the helm). `onAshore` starts
`OnFoot`.

**On foot** (`crew/OnFoot.js`): `start(x, z, heading, home)` puts the `Pirate` on the ground and
points `CameraRig.setTarget` at him (`walker = true`); `stop()` hands the camera back to the ship
and main.js re-seats him at the helm. Keys: WASD/Shift/Space, `E` = `#interact` (ship / bike / ride),
`X` = `quickBoard()` (also the `#back-to-ship` button, shown only while ashore). A 0.3 s `lock`
after `start` stops the E that went ashore from re-boarding at once.

**Sabaody** (`world/sabaody/`): `SABAODY_CENTER` (0, 700), radius 600, 14 `GROVES`, `BRIDGES`
between the walkable ones. Park rides expose `marker`, `board()`, `finished()`, `end()` and `pose`.
Rides sit tangentially to the grove trunk, and park/stage groves use `edgeRoots` so roots stay out
of the rides.

**Giant's Garden** (`world/littlegarden/LittleGarden.js`): `LITTLE_GARDEN_CENTER` (950, 150). The
layout follows a top-down map and is all constants at the top of the file:

- `A`, `B`: the oval's half-sizes; `shoreS(x, z)` is 0 at the centre and 1 on the lumpy coast.
- `AX` / `N`: the skulls' shared slant and its normal; `SKULLS`, `ARENA` (their midpoint),
  `CAMPS` (58 m from each skull towards the arena, `dir` points at the arena).
- `VOLCANOES` `[x, z, radius, height]`, the first is the Hourly Volcano (`this.crater`,
  `this.lavaGlow`); the others smoke lightly (`smallCraters`).
- `LAKE` (ellipse, `lakeS < 1` inside: `heightAt` returns `null`), `CAKE`, `HOUSE`, `LANDING`
  (where the pier meets the west beach), `TRAILS` (including `CAKE_BEND` round the second skull),
  `CLEAR` (clearings). `jungleMask` and `groundHeight` derive the jungle and terrain from these.
- The duel: `FIGHT_TIME` 90 s → `walk-out` → `rest` (`REST_TIME` 22 s) at `seats[camp]` → `walk-in`.
  The volcano erupts at each change. Giants never damage anything.
- `Giant` (`Giant.js`) takes `{ height, weapon, girth, ... }`; `girth` (Bram 1.45) widens the
  torso, legs and shoulders and adds a belly.
- `waxFigure(kind)` (`WaxFigures.js`): `'swordsman'`, `'navigator'`, `'princess'`, human scale,
  origin at the feet, facing +Z; the cake places them at 1.4× on its second tier.

**Canal City** (`world/water7/Water7.js`): `WATER7_CENTER` (-1000, 250), `radius` 560 (covers the
tide train loop). Everything is laid out in local polar coordinates from constants at the top:

- **Heights and radii:**
  - Lower town `Y0` 4, from r 200 to the quay edge at r 300 (304 at the station platform).
  - The great wall at r 200, rising to Main Street `Y1` 36 (r 160..200).
  - The cone (`cone(r)`) climbs from `Y1` at r 160 to `Y2` 72 at the drum (`DRUM_R` 55).
  - The summit plaza is `Y3` 86.
- **Canals and water:**
  - Ring canal r 255..270 at sea level.
  - Main Street canal r 168..180, water at `C1W` 34.5.
  - `FALLS` (45/135/225/315°) is the water line: a chute down the cone (`CHUTE_HW`), a waterfall
    from an arch in the wall at `FALL_Y` (`#waterfalls`: a ribbon mesh plus spray and mist), a
    sea-level fall canal (r 200..255), then a canal to the sea.
  - `RAMP` (180°) is the bulls' water ramp, running from the ring canal up through a gap in the
    wall to the Main Street canal.
- **Stairs:** `WALL_STAIRS` (90/270/330°, r 200→252) and `DRUM_STAIRS` (90/270°, r 55→92).
- **Walls:** `#walls` builds the wall and the drum as open cylinder strips (`ringWall`), with
  gaps for the stairs and the ramp, plus the numbered `BUTTRESSES` with their crane jibs.
- **Houses on the cone:** they stand on the downhill side (`cone(r + d/2)`) and are tall enough
  to bury their uphill side. The house rows leave ring streets free at r ~91 and ~154; chute
  bridges sit on those streets and on Main Street (r 164).
- **Scrapper's House islet:** `FRANKY` is the house and its flat plateau (`flat` 30). `#scrapHeight`
  eases from the plateau into Scrap Island's mound. `scrapPile(..., avoid)` keeps junk off the
  plateau. `frankyHouse()` returns `update` and `dynamic` for the windmill.
- `surf(x, z)` is the single source of truth: `{ land, water }`. The terrain is one polar mesh
  (720 × ~170) sampled from it, with ε-pairs at every boundary so walls and canal sides come out
  sheer. `#water()` builds the raised water from `waterLevelLocal`.
- `heightAt` checks, in order: walk segments (pier, Scrap Island walkway), `#bridgeAt` (arched
  decks: `bridges` [{cx, cz, ax, az, half, hw, base, arch}]), Scrap Island's mound, Dock 1's slabs,
  then `surf().land`. `waterLevel(x, z)` returns the swim height (0 for sea-level water, the
  raised canal / ramp height, `null` on land) or `undefined` beyond the island. It also adds a
  swim-only surface up each waterfall (the sheet, then a tunnel through the wall from `FALL_Y` up to
  `C1W`) that the water mesh never draws, so bulls can climb the falls and on up the chutes.
- Houses and lamps are instanced (one mesh each, per-instance colour), kept out of stairs, the
  ramp, canal bridges and landmark zones; each house is a walking solid. Everything static is
  merged with `mergeStatic`; animated things (train, cranes, water, fx, instanced meshes) are
  listed in `this.dynamic`. **`mergeStatic` would merge an InstancedMesh as a single copy: always
  add instanced meshes to the dynamic set.**
- `SeaTrain` (`SeaTrain.js`): closed `CatmullRomCurve3` (first point = where the nose stops),
  `WAIT` 16 s, then a lap with `ACC`/`VMAX`; cars placed by arc length. Its ride has
  `ready()` (only boardable while waiting) and `finished()` (back after a lap). Pillars standing in
  the sea get ship colliders.

**Swimmers and timed rides (OnFoot):** a `bikeSpots` entry may carry `make()` to build its own
vehicle. If the vehicle's `userData.water` is true (the seahorse) OnFoot swims it with
`#swim`: it only moves where `world.waterLevel` is not null (and the level doesn't jump), follows
the raised water up ramps (pitching with `rotation.x`, order `YXZ`), and E hops off onto the
nearest walkable spot within ~6 m (`#landingSpot`). `userData` also sets `seat`, `seatDrop`,
`pose`, `reach`, `prompt`, `ridePrompt` and `animate(dt, time, speed)`. `World.waterLevel` asks
each island, else falls back to "sea wherever there's no land". A ride with `ready()` is skipped
while not ready, and the pirate is told it's out on its run.

---

## 6. Ship specials (abilities)

**Keys:** **G** is the primary special and **V** is the secondary one. Each class only reacts when
the current ship has its flag, so one key can serve different ships.

| Ship | G | V |
|---|---|---|
| Golden Dawn | `StormLeap`: hold to charge, arc preview, leap | `SunfireCannon`: jaw opens, cannon out, beam |
| Serpent's Kiss | `SnakeFire`: fire cone from the serpents | `LoveBeam`: hearts that petrify for 3 s |
| Crimson Sovereign | – | `BowCannon`: huge exploding ball |
| Iron Admiral | – | `BowBattery`: three bow chasers fire 0.16 s apart, fanned ±0.05 rad (aim assist solves the arc for the centre gun); heavy shells (`heavy: true`, 2.2× ball size) explode on impact for 2× `cannonDamage` each (12% at the default 6, `cause 'battery'`); 14 s cooldown |
| Ember Skiff | – | `FlameBoost`: `controller.boost = 1`, `boostTime = 3`; racer drive speed × (1 + `boostSpeed` 0.7), accel × 2.5; flames scale with `ship.boost`; 9 s cooldown |
| Coffin Boat | – | `FlameBoost` as Ghost Wind (`boostName`); `parts.onBoost()` flares the candles |
| Driftwood Dinghy | – | `FlameBoost` as Oar Rush (`boostName`); `parts.onBoost()` throws big splashes |
| Smoke Trike | – | `FlameBoost` as Smoke Screen (`boostName`); `parts.onBoost()` drops a wall of smoke |
| Frost Cycle | – | `FlameBoost` as Frost Sprint (`boostName`); `FlameBoost.burst` calls `ship.parts.onBoost()` (an ice burst) instead of muzzle puffs |
| Red Tempest | – | `DreadAura`: red dome, stuns ships in 100 m for 4 s, 15% damage |
| Queen's Melody | – | `SoulSiphon`: music-note volley homes in on the nearest enemy (170 m); the first note to land steals 15% hull; the soul flies back and heals 15% |
| Black Requiem | – | `BlackHole`: 100 m dark vortex (wave-draped polar grid + black orb); drags every enemy ship toward the caster for 4.5 s, stopping ~22 m out; 15% (`cause 'blackhole'`) to every ship still inside when it collapses |
| Abyss Diver | – (Z/X dive, Q/E torpedoes) | `TideGrip`: 100 m blue dome; ships inside rise to 18 m (`ship.air`), hang, fall under gravity 24 and take 15% on the splash; frozen (`frozenBy 'room'`) while up |

### 6.1 The ability interface (copy this shape)

```js
class MySpecial {
  constructor({ scene, ship, controller, effects, fish }) {
    this.params = { cooldown: 20 /* ... */ };
    this.label = 'My Special';          // HUD row label
    this.cooldownLeft = 0;
    this.onFire = null;                  // multiplayer: broadcast
    this.onHit = null;                   // our ship hit by someone else's
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyV' && !e.repeat && this.ready) this.fire(); });
  }
  get available() { return !!this.ship.def?.mySpecial; }
  get ready() { return this.available && this.cooldownLeft <= 0 && this.controller.enabled && !this.ship.wrecked; }
  get statusText() { return this.cooldownLeft > 0 ? `recharging ${this.cooldownLeft.toFixed(1)}s` : 'ready (V)'; }
  fire() { /* local effect, then */ this.onFire?.(/* data */); }
  startRemote(ship, owner, data) { /* replay someone else's, may hit OUR ship */ }
  update(dt) { this.cooldownLeft = Math.max(0, this.cooldownLeft - dt); /* ... */ }
  reset() { this.cooldownLeft = 0; /* clear effects */ }
}
```

- If the special **damages ships**, give it `extraTargets` and `localId` (set by `Multiplayer.begin`). Each frame, also test `this.extraTargets?.() ?? []`: these are the bots, and only the host gets them. For each hit target, call `t.damage(amount, cause, point, ownerId)`. See `SnakeFire.update` and `SunfireCannon.#damage`. Without this, bots are immune to it.
- `controller.enabled` is **false** while frozen (`controller.frozen > 0`), in menus or while sunk. That's why `ready` checks it.
- **Three ways to be frozen:** `controller.petrify(sec)` (`frozenBy = 'stone'`, grey stone look, sent as `pt`), `controller.stun(sec)` (`frozenBy = 'aura'`, no stone look, sent as `hk`, dark red crackles) and `controller.lift(sec)` (`frozenBy = 'room'`, Tide Grip; others see the ship in the air through `state.air`, so it needs no flag). The HUD banner picks its text from `frozenBy`. The sea monster has `petrify` (stone) / `stun`.
- Aim assist: `controller.aimAt(from, dir)` returns a target point or `null`.
  - Free roam: the sea monster.
  - Battles: the monster, otherwise the nearest enemy ship in the arc.

### 6.2 Checklist for a new special

1. Add a flag to the ship entry in `shipTypes.js` and mention the key in its blurb.
2. If it needs a moving part, add it in the builder: put it in `ship.parts` and in the `dynamic` set.
3. Create the class in `src/ship/`.
4. In `main.js`:
   - create it and give it to `shipHud`
   - set `mp.<name>`
   - set its `onFire`/`onHit` to send/record
   - add it to the loop, `resetShip()` and the `window` globals
5. `Multiplayer.js`:
   - handle the `fx` kind (or the `fire` kind for projectiles)
   - reset it in `respawn()`
   - if it damages ships, add it to the `extraTargets` wiring in `begin()`/`#stopBattle()` so bots can be hit
6. HUD:
   - **G row** (`sh-burst-row`): `ShipHud` switches the label between Snake Fire and Storm Leap. Add a branch for a new one.
   - **V row** (`sh-heart-row`): shows the first available of `[heart, sunfire, bow, battery, aura, soul, blackHole, room]`, using its `label` and `statusText`. Add your object to that list.
   - Add a `help-*` line in `index.html` and toggle it in `ShipHud`.
   - If it damages ships, add a toast cause (`cause` key passed to `ship.damage`) to the cause map in `ShipHud`.
7. Document it in the README.

### 6.3 Projectiles (`Effects`)

| Call | Behaviour |
|---|---|
| `fireBall(pos, dir, carrier, speed, owner, { big, heavy })` | Gravity, sub-stepped; dies in the water (splash). `big` = 4.5× size, explodes (`bigBlast`) and calls `effects.onBigImpact(p, ball)`. `heavy` = 2.2× size, small blast on a hit, no splash damage. Damage multipliers/causes live in `Multiplayer.ballMul` / `ballCause` |
| `fireTorpedo(pos, dir, owner, speed)` | No gravity, runs under the surface, 7 s life |
| `fireHeart(pos, dir, owner, speed, life)` | No gravity, ignores the water, `heart: true` |

Every sub-step calls `effects.ballHit(b)` (multiplayer ships), then `effects.hitTest(p, b)` (the
monster). Return `true` to consume the ball.

---

## 7. Multiplayer

### 7.1 Model

- **Connection:** `Net.connect()` opens `VITE_WS_URL` (itch build) or `/ws` on the page's host, with `?v=PROTOCOL`.
  - The server answers `outdated` and closes when `v` differs; the client shows "reload the page".
  - **Bump `PROTOCOL` in `server/protocol.js`** whenever old and new builds can't play together (message formats, ship ids, damage rules), and ship the server + itch zip together.
- **Server limits** (public server): origin allow-list + 12 sockets per IP (`server/index.js`, env `ALLOWED_ORIGINS`, `MAX_PER_IP`); in `server/rooms.js` 200 rooms (`MAX_ROOMS`), 200 msg/s per socket with a 400 burst (excess dropped, sustained floods terminated), 64 KB max message, sockets silent for 30 s are dropped (clients ping every 2 s).
  - A host with 7 bots sends about 130 msg/s. If you add bots or raise the state rate, raise `MSG_RATE` too.

- **Rooms:** the server (`server/rooms.js`) only does rooms, the lobby, start/end, scores and **relaying**.
  - Relayed types: `state`, `fire`, `monster`, `monster_hit`, `monster_health`, `chat`, `fx`.
  - Add new relayed types to `RELAY`, or reuse `fx` with a new `kind`.
- **Victim-side hit detection:**
  - Everyone simulates every projectile and beam.
  - You only apply damage to **your own ship** (`Multiplayer.#ballHit`, `#bigSplash`, and the remote branches in SnakeFire/SunfireCannon).
  - Hits on other ships are cosmetic (sparks); their owner reports their own health in `state`.
- **Sinking:** the victim sends `sunk { by }`; the server credits `lastAttacker`.
- **Game modes** (`settings.mode`):
  - `'last'` = last ship standing. The server marks a player `out` once `deaths >= settings.lives`. `sunk` then carries `{ out, alive }`.
  - `'race'` (hosted from the Race Mode menu; the race lobby shows `RACE_FIELDS` and only racer ships; `settings.track` picks the layout): on `start` the server puts anyone not on a racer ship (`RACE_SHIPS`) in a `'skiff'` (old pick kept in `p.pick`, restored by `endRound`), lines them up with `gridFor` and sends those spawns. Clients build the same `RaceCourse` (seeded by `startTime`), `Race.js` holds everyone through the 5 s countdown, tracks gates and sends `finish { time }` (bots: the host, `as`). The server sets `place` / `raceTime`, scores `players − place + 1`, broadcasts `finish { id, place, time }`, and `checkRaceDone` ends the round when everyone has finished or 60 s after the winner (`RACE_GRACE_MS`). Sinkings don't score; ram damage is off; sea beasts don't spawn; `Race` sets `waves.params.calm = RACE.calm` (0.5) for the round and back to 1 on dispose. Each frame `Race.update` (and `BotShip` for bots) calls `course.collide` (islands are solid) and sets `controller.trackFactor` from `course.trackFactor(pos)` (0.55 off the lane), which `ShipController` multiplies into the target speed. Bots steer at `course.aimPoint` (55 m down the lane, or the gate once it's close). Known gap: if hosting moves, the new host's bots start a fresh gate tracker.
  - `checkLastStanding()` ends the round when at most one ship is left (only if the round started with 2 or more entrants). It runs after each `sunk` and each `leave`.
  - Eliminated clients don't respawn. 3 s after sinking, `Multiplayer.#spectate()` points `rig.target` at a surviving ship and sets `mp.outChoice`.
  - **Spectating:** `mp.spectateTargets` = remotes still afloat and not `out`. `mp.spectateStep(±1)` cycles them (bar arrows, `←`/`→`, `A`/`D`, `N`). `#watch(r)` switches the rig to follow mode on that ship.
  - **`mp.outChoice`:** `'choose'` (the *Your ship has sunk* card) when `mp.onlyBotsLeft`, else `'spectate'` (bar only). `onlyBotsLeft` = no other human with `!out`. If a human starts fighting again (took over a bot), an open card drops back to `'spectate'`.
  - **Take-over:** `mp.takeOver(botId)` sends `takeover { id }`. The server accepts it only when the sender is `out`, the bot isn't, and **no human is still fighting**. It deletes the bot, sets the player `out = false`, `deaths = bot.deaths`, `ship = bot.ship`, and broadcasts `takeover { id, bot, name }` + `room`. The taker's `#takeover` reads the bot's position/heading/hull/speed, drops the remote, `setType`s our ship and `respawn(at)`s there with that hull. Everyone else drops the bot remote.
  - **Play again (host):** the menu sends `ship` (back to the picked ship) and `start` mid-round. `begin()` stops a running battle first, so remotes (and bots) are rebuilt, and it `setType`s our ship to the room's `player.ship`.
  - **Round end:** `end` → `Menu.showResults` (winner + scoreboard), which auto-returns to the lobby after 8 s and calls `selectShip(menu.ship)` to undo a take-over's ship swap.
  - Late joiners get `start { spectate: true }`.
  - `'score'` = first to `scoreLimit` sinkings (the old rule).
- **Sea monster:** the **host** owns it.
  - The host schedules attacks (`monster`) and owns health (`monster_health`).
  - Other clients send `monster_hit` (via `fish.networkHit`).

### 7.2 Lobby settings (mods)

These live in `DEFAULT_SETTINGS` in `Multiplayer.js`. The UI rows are `MOD_FIELDS` in `Menu.js`. The host's last choices are saved in `localStorage['pirate.mods']`.

| Key | Values | Applied in |
|---|---|---|
| `weather` | `clear` / `thunder` / `candy` / `fish` / `random` | `begin()` → `storm.setPreset`; `random` re-rolls every `WEATHER_SHIFT` (40 s) of round time (`#updateWeather` in `update()`), never the same twice in a row; the sequence is hashed from the round's `startTime`, so every client and late joiner sees the same sky. Current pick in `mp.weather` |
| `seaBeasts`, `beastRate` | bool; `rare` / `normal` / `frequent` | host's `update()` beast timer |
| `fishRain` | bool | `fish.setActive` |
| `lightning` | bool | storm strikes per minute |
| `aimAssist` | bool | `#aim` (player guns; bots always aim) |
| `cannonDamage` | 4 / 6 / 10 / 15 (% hull) | `#ballHit`; torpedo ×2.5, bow cannon ×5 (×2 for a near-miss splash) |
| `mode` | `last` / `score` | server `sunk` + `checkLastStanding`; client respawn vs spectate |
| `lives` | 1 / 2 / 3 / 5 | server (`livesOf`); wreck text |
| `scoreLimit` | 3 / 5 / 10 / 0 | server, `score` mode only |
| `botSkill` | `easy` / `normal` / `hard` | `BOT_SKILL` in `BotShip.js` |
| `regen` | `off` / `slow` / `normal` / `fast` | `CrewRepair.rate()` for our ship (main.js) and each `BotShip`. Speeds (`REPAIR_RATES`): slow 0.4%/s after 6 s, normal 0.8%/s after 4 s, fast 1.5%/s after 3 s |

**Adding a mod:**
1. Add a default to `DEFAULT_SETTINGS`.
2. Add a row to `MOD_FIELDS` (`type: 'check'` or `'select'`; use `num: true` for numbers).
3. Read `this.settings.<key>` where it applies (client) and/or `room.settings.<key>` (server).

### 7.3 Messages you'll touch

**Lobby and control** (handled by the server itself):

| Message | Direction | Payload / notes |
|---|---|---|
| `host` / `join` | client → server | `{ name, ship, settings }` / `{ name, code, ship }`. Join is refused when the room is full (8) |
| `room` | server → all | `{ code, hostId, settings, started, players: [{ id, name, color, score, deaths, ship, bot, out }] }` |
| `ship`, `settings`, `start`, `end` | client → server | Change ship; host-only settings / start / end |
| `start` | server → all | `{ startTime, settings, spawns: { id: {x, z, h} }, spectate? }` |
| `sunk` | both ways | Client sends `{ by, as? }`. Server broadcasts `{ id, by, out, alive }` |
| `end` | server → all | `{ winner, reason? }` (`reason: 'last'` = last ship standing) |
| `finish` | both ways | Race: client sends `{ time, as? }`; server broadcasts `{ id, place, time }`. `room` players also carry `place`, `raceTime` |
| `takeover` | client → server → all | Client sends `{ id: botId }`; server broadcasts `{ id, bot, name }`. Only when the sender is out and no human is still fighting (see 7.1) |
| `left` | server → all | `{ id, name }` (also sent when a bot is removed) |
| `add_bot` / `remove_bot` / `bot_ship` | host → server | `{ ship }` / `{ id }` / `{ id, ship }`. `add_bot` is refused mid-round in last-standing mode |

**In-game** (relayed to the rest of the room, stamped with `from`):

| Message | Payload | Notes |
|---|---|---|
| `state` | `{ x, z, h, sail, rud, brace, heel, hp, sink, dp, dpp, air, pt, hk, rp? }` | About 15 Hz. Remotes interpolate 120 ms behind. `pt` = petrified, `hk` = Aura-stunned, `rp` = race gates passed |
| `fire` | `{ side, i, p, d, v, kind }` | `kind`: none (ball), `'torpedo'`, `'big'` (Sovereign bow cannon, `side: 'bow'`), `'battery'` (Iron Admiral, `side: 'bow'`, `i` = gun 0–2; one message per shell) |
| `fx` | `{ kind, ... }` | See the list below |

`fx` kinds:

- `boost`: Flame Boost (no payload): bigger exhaust flames on the sender's skiff.
- `burst`: Storm Leap: `p`, `d`, `dist`, `dur`.
- `fire`: Snake Fire: `dur`.
- `heart`: Love Beam: `p`, `d`.
- `sunfire`: Sunfire Cannon: `aim`, a ship-local direction.
- `aura`: Dread Aura (no payload; the dome is centred on the sender's ship). Each client stuns itself when the front reaches it; the host stuns its bots.
- `room`: Tide Grip (no payload; the dome is centred where the sender's ship was). Each client lifts **its own ship** (sets `ship.air`, which goes out in `state.air` so everyone sees it fly) and damages itself on the splash (`cause 'room'`, `mp.lastAttacker` = the caster); the host lifts its bots (`BotShip` now sends its real `air`). The special lives on `mp.tideGrip` - **not** `mp.room`, which is the lobby room.
- `blackhole`: Black Hole (no payload; the vortex follows the sender's ship). Each client drags **its own ship** while it's inside (and toasts once); the host drags its bots via `extraTargets`. Positions are moved directly, so the dragged ship's own speed/heading are untouched. When the vortex collapses, every ship still inside takes `damage` (15%, `cause 'blackhole'`): our own via `inside.has('me')`, bots via `h.bots`; `onHit` sets `mp.lastAttacker`.
- `soul`: Soul Siphon: `target` (a player/bot id, or `'monster'`). Every client plays the same timeline: aura (`cast`), then a note volley from the caster's figurehead (`volley`), then the soul flying home (`flight`). When the **first note lands**, `SoulSiphon.onSteal` → `mp.applySoul(target, owner)` damages **our own ship** if we're the target, or (host) the bot. The caster heals itself on arrival; others see that through its `state.hp`. Targets come from `mp.soulTargets()`.

Ship-specific remote visuals go through `RemoteShip` → `ship` (a full `PirateShip`). Remote ships
therefore have the same `parts` (`sunfire`, `bowCannon`, `mouths`…) and specials can animate them.

### 7.4 Bots

- **Server** (`rooms.js`):
  - Bots are room players with `bot: true` and no socket; they count toward `MAX_PLAYERS` (8).
  - **Add bot** always adds an Iron Admiral (`BOT_SHIP = 'warden'` in `shipTypes.js`, used by `Menu.js`). The host can still switch a bot's ship from its row in the lobby, and players can pick the Iron Admiral too.
  - Host-only messages: `add_bot { ship }`, `remove_bot { id }`, `bot_ship { id, ship }`.
  - Any relayed message, and `sunk`, may carry `as: botId`. The server accepts it only from the host and only for that host's bots, then stamps `from = botId`.
  - The room closes when no humans are left. Hosting moves to a human.
- **Client:**
  - **On the host:** `Multiplayer.#syncRemotes` makes a `BotShip` (`src/game/BotShip.js`) for each bot player.
    - `BotShip` extends `RemoteShip`, so it lives in `mp.remotes` and everything that loops remotes (aim assist, monster targets) sees bots for free.
    - It drives a `ShipController` created with `{ ai: true }` (no keyboard listeners). The AI presses `keys` (`left`/`right`), sets `sailTarget` and calls `fire(side)`.
    - It sends `state`, `fire` and `sunk` with `mp.sendAs(botId, ...)`.
  - **Everyone else** gets ordinary `RemoteShip`s for bots.
  - **Host change:** when hosting changes hands, `#syncRemotes` swaps `RemoteShip` and `BotShip`, keeping each bot's position.
- **Damage to bots (host only):**
  - `#ballHit` calls `bot.damage(amount, cause, point, owner)` or `bot.petrify(sec)`.
  - `#bigSplash` covers bots too.
  - `SnakeFire`, `SunfireCannon`, `DreadAura`, `BlackHole` and `TideGrip` call `extraTargets()` (= `mp.bots` on the host) each frame. Bots have `stun(sec)` and `petrify(sec)`; Tide Grip calls `bot.controller.lift(sec)` and moves `bot.ship.air` itself.
  - Soul Siphon is targeted, so it goes through `mp.applySoul` instead: the host applies it to a bot target.
  - A new damaging special needs the same hook.
- **Tuning:** `BOT_SKILL` in `BotShip.js` sets `think` (decision interval), `scatter` (aim error per metre), `range` (engage distance), `reload` (multiplier) and `arc` (broadside firing arc).
- **Elimination:** when the server's `sunk` says a bot is `out`, the host sets `bot.eliminated`. It then stays down (hidden after 3 s) instead of respawning.
- **Not done yet:** bots don't use G/V specials or dive (sub bots stay surfaced), and lightning and sea-monster impacts don't damage bots.

### 7.5 Testing multiplayer alone

- **Hosting from this machine:** `npm run dev` serves `http://localhost:5173` and the LAN address (`curl http://localhost:5173/__lan` prints it). `Menu.js` fetches `/__lan` once (dev only) and, when the page is on localhost, `#lanUrl()` builds `http://<ip>:<port>`: shown on the main menu (`.lan-link`, Copy) and in each lobby as an invite link `…/?join=CODE`. On load, a `?join=` param is stripped from the URL and opens `showJoin` with the code prefilled. `#copy()` falls back to `execCommand('copy')` because the clipboard API needs a secure page (plain-http LAN addresses aren't). Over the internet: `npm run build`, `npm start` (port 8080), then `cloudflared tunnel --url http://localhost:8080` (see the README).
- **Restart after server changes:** `npm run dev` restarts itself when `server/rooms.js` changes, but `npm start` doesn't: rebuild and **restart `npm start`** after any change.
- **Quickest:** host a room, press **Add bot** a few times, and start. Bots exercise hits, sinking, scoring and last-standing ends with a single tab.
- **Two humans:**
  1. Open two tabs. Host in one, and join with the code in the other. In a console-driven tab, call `await net.connect()` before `mp.join(name, code, ship)`.
  2. Background tabs throttle `requestAnimationFrame`. To keep a hidden tab simulating, pump it:

     ```js
     window.__pump = setInterval(() => { const t = mp.gameTime();
       controller.update(1/30); ship.update(1/30, t, waves); mp.update(1/30, t); effects.update(1/30, t); }, 33);
     ```

- **Watch events:** `net.on('sunk', m => console.log(m))` and `net.on('end', m => console.log(m))`.
- **Tested so far** (with bots and two tabs):
  - Dread Aura on bots (in/out of radius), the sea monster, and our own ship hit by another ship's blast (simulated with `aura.startRemote(bot.ship, bot.id)`)
  - Soul Siphon on the monster (−10, heal +5), on a bot (−5%, heal +5%), with nothing in reach (no cooldown used), and on us (simulated with `soul.startRemote(bot.ship, mp.id, ship, bot.id)`)
  - bots fighting each other and the players
  - state, score and sunk sync
  - host leaving (bots handed over)
  - a full last-standing round ending with the right winner
  - free roam with dummy targets (`extraTargets`): Black Hole (pull to 22 m, 15% on collapse, out-of-radius untouched, victim side via `blackHole.startRemote`), Tide Grip (lift to 18 m, 15% on the splash, victim frozen `'room'` then released), ship collisions (head-on stop, glancing deflection, ram damage with the bow share), crew repairs (wait, then rate; a hit restarts the wait)
- **Not yet tested with two humans:**
  - Sunfire Cannon hits, and the bow cannon's direct hits and near-miss splash
  - Love Beam petrify on a remote player
  - Dread Aura stunning a remote human (and the `hk` crackle on their ship as others see it)
  - Soul Siphon between two humans
  - Black Hole, Tide Grip and ramming between two humans (each side moves/damages its own ship)
  - a full last-standing round between two humans to the end (spectate-only vs take-over gating was checked with two tabs and a scripted server test)

---

## 8. Textures from an atlas

> **Texture pipeline:** every texture tool writes PNG masters to `ArtSource/textures/`. The game loads WebP copies
> from `Art/textures/` (code refers to `*.webp`). After changing textures run `python tools/recolor_emblems.py`
> (after a `build_*_textures.py`) and then `python tools/optimize_textures.py`. Models in `Art/models/` are
> meshopt-compressed GLBs (`npx gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress webp`);
> masters live in `ArtSource/models/`.

Each ship has an atlas in `Art/<Ship>/` and a cutter in `tools/build_<ship>_textures.py`. The
cutter writes to `Art/textures/<ship>/`.

Helpers live in `tools/build_tempest_textures.py`:

| Helper | What it does |
|---|---|
| `cutout(img, thresh, grow, feather)` | Black background connected to the border → transparent |
| `keep_main(img)` | Keeps only the piece under the image centre (drops neighbouring slivers and labels) |
| `tile_x` / `tile_y` | Cross-fade an edge so the texture repeats seamlessly |
| `up(img, scale)` | Upscale (Lanczos) |

Other techniques used in the cutters:

- `key_out(img, is_bg)` (in the Sovereign script): chroma-key a coloured background.
- `key_grey(img)` (in the Melody script): the Queen's Melody sheet sits on a flat dark-grey grid instead of black. It keys grey pixels connected to the border, so black outlines survive. Pieces with a hollow centre (the candy cane) skip `keep_main`, which keeps the piece under the image centre.
- `key_dark(img)` + `fill_rows(img)` (in the Requiem script): the Black Requiem's **black** sails are as grey as the sheet's background, so `key_grey` floods straight into them through gaps in the outline. `key_dark` thickens the ink outline before flooding; `fill_rows` then plugs any bitten-in holes (a pixel is cloth if it lies between cloth both along its row and down its column). Symmetric sails with a bad edge are rebuilt from their clean left half (`mirror_left`).
- Banded hulls: the Melody hull panel is cut into its horizontal paint bands (frosting, gunports, scallops, zebra, chocolate). Each band is wrapped round the lofted hull with `L.band`, instead of stretching the whole side picture.
- Circular or colour masks, e.g. `lion_back` in the Golden Dawn script.
- Generated textures where the atlas has none: dome stripes, the "1" emblem, the serpent skin, the mane strip.

**Measuring crop boxes:**

1. Render a scaled crop with a grid (cyan every 100 px, dim every 20 px) and read off the coordinates.
2. Run the cutter, then look at a contact sheet of the outputs before using them.
3. Watch out for:
   - black pieces on the black background (e.g. a black flag): crop them, don't key them
   - labels attached to a piece through a pole or rod

When an atlas is **replaced** with a new layout, all its crop boxes must be re-measured.

---

## 9. Debugging and verifying

- **Build check:** `npm run build` catches syntax errors fast. One that bit us: `-x ** 2` is a syntax error in JS; write `-(x ** 2)`.
- **Hidden browser tab:** the loop is throttled. To test deterministically, step manually:

  ```js
  const step = (n, dt = 1/30) => { for (let i = 0; i < n; i++) { window.__t = (window.__t ?? 0) + dt;
    fish.update(dt, __t); controller.update(dt); ship.update(dt, __t, waves); effects.update(dt, __t); sunfire.update(dt); } };
  ```

- **Inspect a ship:** use `ship.setType('dawn')`, `ship.parts`, `ship.mergeStats`, and `ship.getObjectByName('figurehead')`.
- **Camera for screenshots:** call `rig.setMode('orbit')`, then set `rig.orbit.target` and `camera.position`, then `rig.orbit.update()`.
- **Weather:** `storm.setPreset('clear' | 'thunder' | 'candy' | 'fish')`.
- **Monster:**
  - `fish.summonMonster({})` summons it.
  - `fish.monster.petrify(10)` freezes it in place, which makes testing hits easy.
- **Console noise:** console errors from earlier HMR reloads stick in the tab log. Confirm real errors in a fresh tab.
- **lil-gui panel:** live-tunes waves, water, sky, camera, ship, weather and fish storm. Hide it with `document.querySelector('.lil-gui').style.display = 'none'`.

---

## 10. Gotchas

- **Sounds:** add a recipe to `RECIPES` in `audio/Sfx.js` and call `sfx.play('name', pos)` where the effect happens. Hook the *effect* (Effects.muzzleBlast, splash...) rather than the input, so other players' actions make sound too; a special's `startRemote` needs its own `sfx.play`. The same sound plays at most every 45 ms (a broadside fires 6 at once).
- **Auto quality** ignores hidden/unfocused tabs and frames over 0.25 s; otherwise a throttled background tab looks like a slow PC and lowers the graphics for good.

- **`THREE.MathUtils.smoothstep(x, min, max)` needs `min < max`.** For a falling edge, use `1 - smoothstep(...)`.
- **Shader patches:** three's chunks are `#include <name>` *with angle brackets*. Replacing `'#include name'` silently does nothing.
- **Python scripts:** write file-editing Python scripts to a file and run them with `PYTHONUTF8=1`. Bash heredocs choke on emoji and unicode, and Windows Python defaults to cp1252 (it once truncated `index.html`).
- **Cannonballs and waves:** cannonballs are sub-stepped, and the first 0.25 s ignore wave crests so a crest can't swallow them at the muzzle. Keep both if you touch `Effects.update`.
- **Stone materials:** `ship.setPetrified(on)` swaps in cached stone clones and stores `userData.liveMaterial`. Anything that replaces materials at runtime must restore through it.
- **`controller.enabled` is a getter** (`_enabled && !frozen`). Use `setEnabled()`, never assign `enabled`.
- **Serpent frames:** the serpents' ring frames use the ship's lateral axis (not world up), because the bodies are vertical.
- **`mp.remotes` holds `BotShip`s on the host.** Check `r.isBot` before assuming a remote is network-driven. Bots ignore `push()` (state), and their `health`/`sink` come from their own simulation.
- **Bots have no socket.** On the server, `send()` must stay null-safe (`ws?.readyState`), and room cleanup counts **humans** only.
- **Eliminated ships are hidden** (`ship.visible = false`). Code that targets or hit-tests ships should skip invisible ones (`#inside` and `enemiesOf` already do).
- **`menu.hide()` must reset `menu.screen`.** `mp.onRoom` re-renders the lobby whenever `screen` is `lobby`/`join`/`wait`, and `room` arrives mid-battle (every `sunk`). A stale `screen` drew the lobby over the game and over the pause menu (z-index 50 > 45), so Resume/Leave couldn't be clicked.
- **Overlays need `.hidden` to win.** `#outui.choose` / `.spectate` set `display`, so `#outui.hidden` uses `!important`. An invisible full-screen overlay still eats mouse drags (the camera stopped turning after a take-over).
- **Ship collisions only move/damage `owned` bodies**: our ship, and bots on the host. Another
  player's ship is pushed by *their* game (each side moves its own ship ~65% of the overlap, so
  they separate without fighting). Ram damage is victim-side like cannonballs: we damage our own
  ship (`cause 'ram'`, `mp.lastAttacker` = the other ship) - the rammer's bow takes `bowShare`.
  Bodies come from `collisions.bodies()` in main.js; it runs after `mp.update` each frame.
- **Crew repairs detect damage by watching `ship.health` go down** (not via `onDamage`), so silent damage like poison ticks also pauses them. Anything that *sets* health lower directly counts as a hit; raising it (heals, respawn) doesn't.
- **Textures are `.webp` in code, `.png` in tools.** Tools write PNG masters to `ArtSource/textures/`; nothing reaches the game until `tools/optimize_textures.py` runs. A new texture referenced as `foo.png` in code won't load.
- **The `build_*_textures.py` scripts write the original emblem colours.** Run `tools/recolor_emblems.py` after them.
- **Asset URLs must be relative** (`import.meta.env.BASE_URL + ...`, never a leading `/`): the itch build runs from a subfolder (`base: './'`). Dev-only endpoints (`/__lan`, `/__save-model`) must stay behind `import.meta.env.DEV`.
- **`const pirate` must be created right after `world`** in main.js: callbacks wired in between use it (TDZ error otherwise).
- **Islands in a hidden browser pane run at ~2 fps.** For tests, step `world.update`, `onFoot.update` and `docking.update` by hand from the console. The How to Play card swallows Enter while open.
- **Don't lower `camera.far` below ~22000** when filming islands from afar: the sky dome (radius ~21 km) gets clipped and the sky turns black.
- **Polar meshes wind backwards easily.** With rings of increasing r and angle increasing counter-clockwise, triangles are `(a, b, a+1)` / `(b, b+1, a+1)` (a = this ring, b = next angle); the other order faces down and is culled.
- **Don't set `scene.fog = null`** to look at an island from far away: `Storm.update` reads `scene.fog.color` every frame. Lower the fog density instead.
- **`hud.wreckText = ''` (not `null`) hides the wreck banner.** `null` falls back to the free-roam "Press Enter to repair" text whenever the ship is wrecked.

---

## 11. Ideas / open threads

- Test the newer specials and last ship standing in a real two-human battle (see §7.5).
- Bots: use G/V specials (Storm Leap escapes, Snake Fire at close range, Sunfire/bow cannon at range), dive with the Abyss Diver, take lightning/monster damage, and maybe team modes.
- Spectating: a free-camera option; hide our own hull/speed HUD while spectating (it shows the sunk ship's 0%).
- G specials for the Red Tempest, Crimson Sovereign and Queen's Melody.
- The Golden Dawn atlas has no lawn panel; `grass.png` is from the old pack.
- Remote ships currently rebuild their whole model when the player switches ship in the lobby. That's fine for now, but there are no LODs.
- Sound: `audio/Sfx.js` covers cannons, blasts, splashes, hits, specials, sinking, race countdown/power-ups and results. Still silent: the sea monster, lightning strikes (storm ambience has thunder), ramming. `StormAudio` and `ShipSong` keep their own AudioContexts but follow the K mute.
