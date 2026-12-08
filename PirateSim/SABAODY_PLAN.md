# Free Roam Islands – Phase 1 island: Sabaody Archipelago

Plan for adding the first explorable island to Free Roam: a pirate figure on the ship's deck, a dock to moor at, and an on-foot mode for walking the island.

> **Status (December 2026): built.** Phases 0-6 are in the game: the groves, bubbles, the Grove 41
> pier with docking, the pirate at the helm, walking ashore (bridges, bubble bikes) and the
> landmarks, plus Sabaody Park's Ferris wheel, swing ride and roller coaster (rideable, clear of the
> trees). Ashore, **X** (or the *Back to ship* button) is a quick exit to the helm. Phase 8's
> "next island" became **Little Garden** (`src/world/littlegarden/`). See the README's
> *Free-roam islands* section and DEV_GUIDE §5b for how it all fits together. Phase 7 (life and
> polish) and the rest of Phase 8 (`IslandDef`, world map) are still open.

## How it fits the current game

- **Free Roam** starts in `startFreeRoam()` (`src/main.js`). The ship respawns at the origin through `resetShip()`, and `game.mode === 'free'` gates world tweaks (T/M/B keys).
- **Frame loop** (`src/main.js`) updates in this order: controller → ship → collisions → camera rig → ocean, sky, effects. The island hooks in here.
- **Ships** use the ship-local frame: +Z is the bow, waterline y = 0, and `ship.body` carries bob, pitch and roll. Racers already have riders built from primitives (`skiff/captain.js`, `raft/rider.js` and others). The pirate on the big ships can follow the same pattern.
- **Collisions** (`ShipCollisions.js`) only handle ship against ship, using waterline capsules. Island shores need a new static collider.
- **Camera** (`CameraRig.js`) has `follow`, `orbit` and `fly` modes, and `follow` takes a `target`. That makes switching from ship to pirate a target swap.
- **Assets** live in `Art/` (WebP textures, meshopt GLB) and their sources in `ArtSource/`. Load them with `import.meta.env.BASE_URL + …`.
- The reference screenshots are for mood, layout and colour only. Don't ship them as textures. Make the game's own textures with `tools/` (the same pipeline as the ship atlases).

## The island design (scaled for a sailing game)

The archipelago is a cluster of giant mangrove trees. Each tree's numbered "grove" is a small island on a root platform, and its roots release floating bubbles. Groves are grouped into districts. We build a **compact version: about 8 groves in a ring of roughly 600 m**, about 900 m north of the free-roam spawn.

Wiki facts (checked): 79 Yarukiman Mangrove groves, joined by bridges over the roots. Districts: 1–29 lawless, 30–39 Sabaody Park, 40–49 tourist shops, 50–59 shipping and coating, 60–69 Marine base (base on 66), 70–79 hotel town. Transport is bubble bikes ("Bon Chari") and floating bubbles. The tree resin makes the bubbles and the ship coating.

| Grove | District | Landmark (reference image) |
|---|---|---|
| 1 | Lawless zone | Human auction house: domed building with spires and a moss-covered roof (image 1) |
| 13 | Lawless zone | Shakky's Rip-off Bar: round stone tower with a green dome and a wooden sign (image 5) |
| 33 | Sabaody Park | Sabao Dome concert stage with light towers and a crowd area (image 2) |
| 32–34 | Sabaody Park | Park gate, bubble Ferris wheel, pirate-ship swing, roller coaster (image 3) |
| 35 | Sabaody Park | Antonio's Graman snack stall with a striped awning (image 4) |
| 41/42 | Tourist area | **Ship berth**: wooden pier and mooring posts (the crew docked here in the story) |
| 50s | Shipping | Coating workshop |
| 66 | Marine base | Optional later: the Marine base |

Signature look: huge pale-teal trunks rising out of frame, grass on top of the roots, a soft green-blue haze, and **bubbles everywhere**. The bubbles carry most of the identity, so they get the most attention.

---

## Phase 0 – World foundations (no visuals yet)
- `src/world/World.js`: a registry of islands that are active only in free roam. Each island provides `group`, `update(dt, time)`, `heightAt(x, z)`, `colliders` and `docks`.
- **Static shore colliders**: extend `ShipCollisions` with static circles and capsules per root and trunk. The ship is pushed out and loses speed. Ram damage is optional; leave it off on islands.
- Hook it into `main.js`: build the islands in `startFreeRoam()`, hide them in `enterMenu()` and in battles, and call `world.update` in the loop.
- Add a small **compass/marker** on `ShipHud` pointing at the island, so players can find it.
- **Done when** a placeholder cylinder sits at the island position, the ship bumps off it, and it only appears in free roam.

## Phase 1 – Groves and terrain
- `src/world/sabaody/buildGrove.js`: a procedural mangrove tree with a flared trunk (lathe or loft, reusing `loft.js` ideas), arching roots dipping into the sea, and a flat grassy root-top platform at about y = 3–6 m. Add a big painted **grove number** on the trunk.
- Build the canopy as a few large, soft, low-poly blobs high up, faded into the haze. The trunks should read as "too tall to see the top".
- Lay out 6 groves plus a few distant background trunks as cheap billboards for scale.
- Generate textures into `ArtSource/textures/sabaody/` (bark, grass, moss, planks), then run `optimize_textures.py`.
- Add a local fog and tint near the archipelago. Blend the `Sky` and fog colour as the ship approaches.
- **Done when** you can sail around and between the groves at a steady frame rate on the `medium` quality level.

## Phase 2 – Bubbles (the signature effect)
- `src/world/sabaody/Bubbles.js`: instanced spheres with an iridescent thin-film shader (a fresnel rainbow, mostly transparent). They spawn from root tips, wobble, rise slowly and pop at a height limit.
- Include a few **large rideable-looking bubbles** drifting at head height for scenery.
- Add a pop sound and a soft ambient recipe in `audio/Sfx.js`.
- Respect the quality levels in `ui/Quality.js` (bubble count).
- **Done when** bubbles stream from the roots and stay cheap on the `low` level.

## Phase 3 – Dock and mooring (Grove 41)
- On Grove 41, build a pier with posts, a ramp up to the grove top, lanterns and a "BERTH" sign.
- **Dock zone**: a box in front of the pier. Inside it, below about 3 knots, the HUD shows **"Press E to dock"**.
- Docking takes about 2 s: the controller is disabled, the ship lerps to the berth pose with its sail lowered, and it stays moored with only a gentle bob. Rope meshes run from the bow and stern to the posts.
- **Cast off**: pressing E at the helm reverses this and pushes the ship back into open water.
- `resetShip()` and the Enter-repair must still work from a moored state.
- **Done when** every battle ship (all hull sizes) docks cleanly without clipping the pier.

## Phase 4 – A pirate on the ship
- `src/crew/Pirate.js`: an original pirate built from primitives, about 1.8 m tall, in the same style as `skiff/captain.js` (hat, coat, sash, boots). Use shared materials and clone them before tinting. It has a few poses: idle sway, holding the wheel, and walking.
- Mount it on `ship.body` at a **per-ship helm position**. Add a `helm: [x, y, z]` field to each entry in `shipTypes.js`, since deck heights differ between Dawn, Sovereign, Warden and the others.
- While sailing, it leans into heel and turns, like the existing rider `animate()` functions.
- Show it only on non-racer ships, which already have a built-in rider. Show it in free roam only at first, and add it to battles later as an option.
- **Done when** the pirate stands at the wheel on every battle ship and moves with the ship's roll.

## Phase 5 – On-foot exploration
- `src/crew/OnFoot.js`, a walking controller: WASD relative to the camera, Shift to run, Space to jump, and gravity onto `island.heightAt()` plus walkable deck and pier surfaces.
- **Walkable surfaces**: a simple list of heightfield patches and ramps per grove, plus box blockers for buildings and trunks. Use simple capsule-against-shape tests; no physics library is needed.
- **Mode switch**: when the ship is docked, pressing E hands the camera's `follow` target to the pirate. The ship controller is disabled, and the pirate walks down the ramp. Back at the berth, E boards the ship and returns the target to it.
- **Getting between groves**: the groves are separate islands, so add **root bridges** or a **bubble-taxi**. A bubble-taxi is a floating bubble seat at each grove; pressing E flies the pirate to the next grove on a scripted arc.
- Update the camera with a shorter `follow` distance on foot (`minDistance` about 3), and keep it out of trunk colliders.
- Add the new keys to `HowToPlay.js` and `README.md`.
- **Done when** you can dock, walk across Grove 41, take the bubble-taxi to Grove 1 and back, and sail away.

## Phase 6 – Landmarks
Build each landmark from primitives plus original textures, so it's recognisable by shape and colour, not copied artwork.
1. **Auction house** (Grove 1): a dome with a thatched gable, two tall spires with pointed caps, and an arched entrance. Interior is optional.
2. **Rip-off bar** (Grove 13): a stone drum base, a green onion dome with a wooden sign, and lanterns. Make the door an interior trigger, for example "rest here: full hull repair".
3. **Snack stall** (Grove 35): a striped canopy, a counter with stacked boxes and a vendor NPC. Interacting gives a small buff, such as a 30 s speed boost.
4. **Theme park** (Groves 32–34): a rotating Ferris wheel with bubble gondolas, a swinging pirate-ship ride, an animated coaster loop with a train, and a gate with bulb lights.
5. **Concert stage** (Grove 33, optional): truss towers with sweeping spotlight cones at night, and instanced low-poly crowd billboards.
- Add a sign or prompt on each landmark (`ShipHud.toast`) with its name and a line of flavour text.

## Phase 7 – Life and polish
- **NPCs**: a handful of townsfolk wandering simple paths, plus a few docked NPC ships at the shipyard.
- **Day/night**: the stage lights, lanterns and park bulbs turn on with `Sky` time.
- **Ambient sound** zones per district: market chatter, park music box, bar.
- **Weather**: tone the storm down near the archipelago, and keep the sea monster away from the docks.
- **Performance pass**: merge static meshes (`mergeStatic.js`), give each grove a level of detail (LOD) and switch off groves the camera can't see, then check every `Quality` level.
- **Save**: remember "last docked at Sabaody" in `localStorage` and offer "Start at Sabaody" in free roam.

## Phase 8 – Ready for more islands
- Turn the Sabaody-specific parts into a reusable `IslandDef` (groves/terrain, docks, landmarks, NPCs, ambience). The next island then mostly becomes data plus a few builders.
- Add a world map overlay showing discovered islands.

---

## Suggested order and size
| Phase | Rough size | Playable result |
|---|---|---|
| 0–1 | Medium | Sail around the groves |
| 2 | Small | Bubbles give the place its feel |
| 3 | Medium | Dock and cast off |
| 4 | Small–Medium | Pirate at the helm |
| 5 | Large | Walk the island |
| 6 | Large (each landmark is Small–Medium) | Landmarks to visit |
| 7–8 | Medium | Polish, then the next island |

Phases 4 (pirate) and 1–2 (island visuals) don't depend on each other and can be built in parallel. Phase 5 needs both 3 and 4.
