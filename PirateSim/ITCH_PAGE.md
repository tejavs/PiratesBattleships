# itch.io page — PirateSim

Draft text and settings for the itch.io project page. Copy the sections into the itch.io editor.
(Don't mention any anime/manga series anywhere on the page, in tags or in screenshots.)

---

## Project settings (Dashboard → Create new project)

| Field | Value |
|---|---|
| Title | **PirateSim** (alternatives: *Pirate Battles*, *Stormbound Seas*) |
| Project URL | `piratesim` (or `pirate-battles`) |
| Short description / tagline | Broadsides, sea monsters and boat races on a living 3D ocean - with friends or bots, right in your browser. |
| Classification | Games |
| Kind of project | **HTML** |
| Release status | In development (switch to Released later) |
| Pricing | **No payments** (keep it free - see ITCH_PLAN.md copyright notes) |
| Uploads | `release/pirate-sim-itch.zip` → tick **"This file will be played in the browser"** |

### Embed options
| Field | Value |
|---|---|
| Viewport dimensions | **1280 × 720** |
| Mobile friendly | **Off** (keyboard + mouse game) |
| Automatically start on page load | Off (click to launch: lets audio start and gives the game keyboard focus) |
| Fullscreen button | **On** |
| Enable scrollbars | Off |
| SharedArrayBuffer support | Off (not needed) |

### Details
| Field | Value |
|---|---|
| Genre | Action (secondary feel: Racing) |
| Tags (max 10) | `pirates`, `naval`, `multiplayer`, `3D`, `racing`, `boats`, `ocean`, `local-multiplayer`*, `physics`, `three-js` |
| AI generation disclosure | Answer honestly for code/art made with AI tools |
| Inputs | Keyboard, Mouse |
| Accessibility | Configurable graphics (Low/Medium/High/Auto), sound toggle (K) |
| Platforms | Windows, macOS, Linux (browser) |
| Community | Comments: on |
| Visibility | **Restricted** first → test → **Public** |

\* `local-multiplayer` only if you want LAN play advertised; online play works through the hosted server.

---

## Description (paste into the main description box)

**Raise the sails, run out the guns, and rule a stormy 3D sea.**

PirateSim is a browser naval-combat and boat-racing game on a real-time ocean: rolling waves that toss your ship,
thunderstorms with pink lightning, raining fish, a giant sea eel - and up to 8 ships fighting it out.

### ⚔ Battles (up to 8 ships)
Host a room, send your friends the 5-letter code, fill empty seats with bots, and go:
- **Last ship standing** (with lives) or **first to N sinkings**
- **8 battle ships**, each with its own special attack: a sun-fire beam, a stunning aura, a black-hole vortex,
  a soul-stealing song, a bow battery, a sea-lifting dome, flame breath, heart beams that turn ships to stone...
- Broadsides that follow the waves, ramming, crew repairs, spectating when you're sunk
- The host sets the mods: weather, sea beasts, fish rain, lightning strikes, cannon damage, bot skill

### 🏁 Race Mode
Five one-man racers - a fire-engine skiff, an ice-road bicycle, a smoking amphibious trike, a rowing dinghy and
a candle-lit coffin boat - on buoy-lane tracks with gates, laps and a minimap. Grab golden orbs and throw
**frost snares, flame shots, rocket punches, smoke bombs and phantom slashes** at the racer ahead.

### 🌊 Free Roam
Sail alone with every weather: clear skies, thunderstorms, a **cotton-candy storm** with a sticky pink sea, and a
**fish storm** where koi, sharks and pufferfish rain from the sky and a giant eel hunts you.

### Controls
| | |
|---|---|
| **W / S** | more / less sail (speed) |
| **A / D** | steer |
| **Q / E** | fire the left / right broadside |
| **V / G** | your ship's special attacks |
| **Space** | race: throw your power-up |
| **Z / X** | dive / surface (submarine) |
| **Mouse drag / wheel** | look around / zoom · **C** camera mode |
| **Tab** | scoreboard · **Esc** pause · **K** sound on/off |

*Click the game first so it gets your keyboard. Best in Chrome, Edge or Firefox on a desktop or laptop.*

### Playing online
Online rooms run on a free server that naps when nobody is playing - the first player may see
"Waking up the game server..." for up to a minute. After that it's instant.

### Notes
- Graphics: **Auto** (default) lowers quality if your computer struggles; pick Low/Medium/High on the main menu.
- Made with three.js. No downloads, no accounts.

---

## Screenshots (made 2026-12-03, 1280×720 PNG, in `release/screenshots/`)
Upload in this order (the first is the one people see first):
1. `03_battle_fleet.png` - two Iron Admirals squaring up in a storm
2. `05_race_gate.png` - Ember Skiff boosting through Gate 1, a rowing dinghy alongside
3. `08_sea_monster.png` - the giant eel rising beside a ship in the fish storm
4. `07_cotton_candy_storm.png` - the sticky pink sea
5. `04_battle_broadside.png` - a broadside's smoke
6. `06_race_island.png` - the skiff flaring past an island

Skip `01_storm_sailing.png` / `02_storm_broadside.png` (Red Tempest): its recoloured jolly roger is still recognisable,
so keep it off the store page. The battle/race shots use ships with neutral emblems.
Re-take: dev server → `window.__shot('name.png')` in the console saves the canvas to `release/screenshots/`
(dev-only `/__save-shot` endpoint in vite.config.js).

## Cover image
`release/screenshots/cover_draft.png` (630×500): the battle shot with the title. Fine to launch with; a hand-made
cover would be better later.

## Upload checklist
1. itch.io → Dashboard → **Create new project**; fill in the settings table above.
2. Upload `release/pirate-sim-itch.zip` → tick "played in the browser"; embed 1280×720, fullscreen button on.
3. Paste the description; add the cover and the screenshots in the order above; tags; genre.
4. Visibility **Restricted** → Save → open the page: launch, click in, host a battle (wait for the server to wake),
   add bots, start; try a race; try fullscreen.
5. Happy → set **Public**. Post a devlog.

## After publishing
- Post a short devlog ("PirateSim is out - battles, races, sea monsters") so it shows up in feeds.
- Share the page link with friends to test online battles; watch `https://piratebattles.onrender.com/healthz`.
