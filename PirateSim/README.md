# PirateSim

A pirate ship battle game in the browser (Three.js + Vite): a real-time Gerstner-wave ocean, weather,
sea monsters, eight ships with special attacks, and multiplayer battles with bots.

For development notes (architecture, recipes for new ships/specials/mods, multiplayer protocol, testing) see **[DEV_GUIDE.md](DEV_GUIDE.md)**.

## Run

```
npm install
npm run dev
```
Then open http://localhost:5173. Other devices on the same Wi-Fi/LAN open the *Network* address
Vite prints (e.g. `http://192.168.1.23:5173`). The main menu shows it as a link with a Copy button, and every
lobby has an **invite link** (`?join=CODE`) that drops friends straight onto the Join screen with the code filled in. To play over the
internet see [Playing together](#playing-together).

**itch.io build:** `npm run build:itch` builds with `.env.itch` (the hosted room server address) and writes
`release/pirate-sim-itch.zip` (index.html at the root) to upload as an HTML game. See [ITCH_PLAN.md](ITCH_PLAN.md).

**Textures:** the game loads WebP files from `Art/textures/`; the PNG masters live in `ArtSource/textures/`.
After running any texture tool, run `python tools/recolor_emblems.py` (after a `build_*_textures.py`) and then
`python tools/optimize_textures.py`.

## Game modes

The game opens on a **title menu**:

- **Free Roam** - sail alone with everything: all weathers (`T`), the sea monster (`M`), fish
  bursts (`B`), and the full settings panel. Three islands to moor at and explore on foot (see
  [Free-roam islands](#free-roam-islands)).
- **Host Battle** - creates a room with a 5-character **code** and opens the lobby. The lobby
  shows the code and the address friends should open. As host you pick the **mods**:
  weather (or 🎲 random: it changes every 40 seconds), *sea beasts spawn at random* (+ how often), fish rain, lightning strikes ships,
  cannon aim assist, cannonball damage, the **game mode** (last ship standing + lives, first
  to N sinkings), bot skill and **crew repairs** (off / slow / normal / fast). Start whenever
  you like; people can also join a battle already in progress.
- **Join Battle** - type the host's code.
- **🏁 Race Mode** - its own menu: pick a **one-man ship** (only those race; they don't appear in
  battles), then **Host Race** (race lobby: track, laps, weather, lightning, fish rain, bot skill) or
  **Join Race**. Start with nobody else for a solo time trial.

**Choosing a ship:** the main menu has a ship picker (◀ ▶). The ship you pick sails in the
background of the menu, is the one you use in Free Roam, and is the one you bring to battles.
In the lobby every crew's ship is listed and you can still switch with the *Your ship* dropdown.
Bots added in the lobby sail the **Iron Admiral** (the navy ship); the host can still switch a
bot's ship in its row. Ships: **Red Tempest** (dragon-figurehead three-master, 12 guns), **Golden Dawn** (lion-sun ship, 8 guns),
**Crimson Sovereign** (crimson-sailed galleon with a gold bow cage, giant bow cannon and mermaid,
12 guns), the **Iron Admiral** (navy three-master with a three-gun bow battery, 12 guns), **Serpent's Kiss** (serpent-drawn palace galleon, 8 guns), **Queen's Melody**
(a cake of a galleon, 10 guns), the **Black Requiem** (a dread pirate's ship between two giant logs,
10 guns) and the **Abyss Diver** (submarine, torpedoes) - plus the one-man racers, the **Ember Skiff**, the **Frost Cycle**, the **Smoke Trike**, the **Driftwood Dinghy** and the **Coffin Boat** (race mode only). All but the Abyss
Diver (a 3D model) are built in code from their reference art (`ArtSource/tempest`,
`ArtSource/dawn`, `ArtSource/sovereign`, `ArtSource/warden`, `ArtSource/skiff`, `ArtSource/frost`, `ArtSource/trike`, `ArtSource/dinghy`, `ArtSource/raft`, `ArtSource/viper`, `ArtSource/melody`, `ArtSource/requiem`),
so their sails furl and billow, flags fly, yards brace and the helm turns.

**Dread Aura (Red Tempest only):** press **`V`**: the ship gathers itself in a red aura with
crackling red and black sparks, then a translucent red dome bursts outward to **100 m** with red
and black lightning dancing on its front and a shockwave ring on the water. Every enemy ship the
front passes is **knocked out for 4 s** (stops dead; no steering, guns or specials - that player
sees "Overwhelmed by the Dread Aura!" and their ship crackles with dark red sparks) and takes **15%**
damage. The sea monster is stunned in place too. Your own ship is unaffected. It then recharges
for 20 s. Synced in battles (works on players and bots). Tune it in `src/ship/DreadAura.js`.

**Queen's Melody** (procedural, textures cut from `ArtSource/melody` by
`tools/build_melody_textures.py`): a long three-master painted like a layer cake - chocolate keel,
a chocolate-zebra swirl band, cream-puff scallops, a magenta gun deck, and frosting dripping
over the top (golden caramel forward, pink icing on the tall stern castle). The broad, rounded
bow is wrapped in a white cake tier, with waffle diamonds down the stem and a **3D queen head**
jutting out as the figurehead (huge grin, red nose, freckles, pink striped hat with a gold crown,
green/orange petal collar and white ruff). The forecastle carries a big four-tier birthday cake
with lit candles and strawberries, crowned with a gold crown, plus a 3D candy cane, chocolate and
striped sticks and a wafer sandwich; the stern castle has a big ice-cream cone, wafer sticks, a
wafer transom with the crowned face and a QUEEN banner. Sails: the queen's Jolly Roger with the
big pink QUEEN sail above it forward,
polka-dot candy sails amidships, pink striped sails aft; each mast has a pudding (flan) fighting
top and a purple cap. 5 cannons a side.

It **sings as it sails**: every few seconds a "Ship~ ship~ ♪" lyric bubble pops up over the
figurehead, colourful music notes (♪ ♫ ♩ ♬) drift up from the queen head and the decks, and a
little synthesized voice sings "ship ship" (a short hiss + "i" vowel per syllable, a random
two-note tune; louder the closer your camera is, and it starts after your first click or key
press). Other players' and bots' Queen's Melodys sing too. Turn the notes, the singing and its
volume on/off under Ocean settings → **Ship**. Code: `src/fx/ShipSong.js`.

**Soul Siphon (Queen's Melody only):** press **`V`**: the queen's ship flares with a
violet-pink aura and locks onto the nearest enemy within **170 m** (ships ahead are preferred;
an enemy ship or the sea monster). She sings: a volley of **12 music notes** pours out of the
queen head and curves in on the target on fanned-out arcs, bursting into pink sparks as they
hit. The first note to land steals the life - the target loses **15% hull** (the monster loses
10 health) - and a ghostly soul drifts back to her ship; when it arrives, the Queen's Melody
**heals 15%**. If nothing is in reach it says so and no cooldown is
used. It then recharges for 16 s. Synced in battles (works on players and bots). Tune it in
`src/ship/SoulSiphon.js`.

**Black Requiem** (procedural, textures cut from `ArtSource/requiem` by
`tools/build_requiem_textures.py`): a dread pirate's ship. A short, tubby navy-blue hull with a white
wale, gold scroll trim and a white cap rail rides between **two giant logs** lashed on with rope
(the log ends show their growth rings; the guns fire out of square red ports in the logs, 5 a
side). At the bow a **3D horned skull** biting two crossed katanas glares over white plating with
a gold band, white-and-red collar arcs and a red sash down the stem. Aft, a tall navy **cabin**
with a wavy white-trimmed roof, a row of blue stern windows, a gold medallion and lanterns on its
corners. Three masts of ragged black sails - a skull banner and the three-skull Jolly Roger - on
pinkish ringed yards with gold crow's-nest cups, rope-ladder shrouds, and black and yellow lateen
sails on a short mast over the cabin. The logs count as hull: cannonballs hit them and ships
bump into them.

**Black Hole (Black Requiem only):** press **`V`**: darkness oozes up off the deck, then a black
vortex spreads over the sea to **100 m** (the Dread Aura radius) - spiral arms of black and purple
riding the waves, a glowing purple rim, and a black orb with a spinning ring hanging above the
masts. For **4.5 s** every enemy ship inside is **dragged toward you** (15 m/s at the edge, up to
24 m/s near the middle; they can still steer and shoot, and the pull stops ~22 m out so they end
up alongside - where ship collisions take over). Dark wisps stream in from the edge. Then the
darkness collapses into the orb with a purple burst, and every enemy ship still inside takes **15%** damage. It recharges for 24 s. Synced in battles
(works on players and bots; the dragged player sees a toast). Tune it in `src/ship/BlackHole.js`.

**Tide Grip (Abyss Diver only):** press **`V`**: a translucent pale-blue dome with a faint
turning grid spreads out to **100 m** round the submarine (it works surfaced or submerged). Once
it stands, every enemy ship inside is **lifted out of the sea to ~18 m**, hangs there helpless
(no steering, guns or specials - that player sees "Lifted!"), then **drops back** and takes **15%**
damage in a big splash (camera shake for the victim). Deep subs (> 4 m) are out of reach. It
recharges for 20 s. Synced in battles (works on players and bots; a drop that sinks a ship counts
as the caster's kill). Tune it in `src/ship/TideGrip.js`.

**Storm Leap (Golden Dawn only):** hold **`G`** to charge (2.5 s to full). A dashed golden arc and a
landing ring + light beam show where you will land (60 m at a tap, up to 300 m fully charged;
the HUD shows charge and distance). Release to blast out of the stern and fly the arc; you
splash down with some speed carried over. It then recharges for 16 s (the timer restarts after
every use). Other players see the blast, the flight and the splash. Tune it in
`src/ship/StormLeap.js` (`params`).

The **Golden Dawn** is built from `ArtSource/dawn` (cut by `tools/build_dawn_textures.py`):
round wooden hull with a black band sweeping into the big "1" ring, red porthole bulwarks with
white trim and scroll curls, tall red shields either side of the 3D lion-sun figurehead (round face, muzzle, hinged jaw, petal mane, crossbones), the helm
on the foredeck behind the lion, a lawn deck with a swing tree and palm, the sun-crest sail and
domed crow's nest on the foremast, the striped sail aft, a two-storey aft castle topped by the
domed library, and the Storm Leap barrel out of the stern.

**Bow Cannon (Crimson Sovereign only):** press **`V`**: the giant gun in the gold bow cage kicks
back and fires one huge cannonball in an arc. It aims for a target ahead (sea monster / enemy
ship, solving the elevation for the arc), otherwise it lobs about 250 m straight ahead. It
explodes on impact: a direct hit takes 30% off an enemy ship (5x a normal ball) or 60 off the
sea monster, and if it lands in the water within 14 m of a ship the blast still does 12%. The
recoil slows you a little. It then reloads for 16 s. Tune it in `src/ship/BowCannon.js`.

**Iron Admiral** (procedural, built from the blueprint & texture pack in `ArtSource/warden/atlas.png`, cut by
`tools/build_warden_textures.py`): a navy three-master - a blue planked hull with two tan gun strips of round
ports and a white wale, white rails, a white balustrade round the raised stern castle, a row of arched stern
windows and quarter windows, a deckhouse amidships, a white scroll figurehead over blue waves at the bow with
anchors at the cheeks, white sails with a navy anchor emblem on the courses and blue-and-white striped topsails,
two jibs on the bowsprit and striped pennants. 6 cannons a side.

**Bow Battery (Iron Admiral only):** press **`V`**: the three heavy chasers side by side on the forecastle fire
one after another (left, centre, right), a slightly fanned volley of heavy shells. Aim assist solves the arc
for a target ahead (sea monster / enemy ship); otherwise they lob straight ahead. Each shell bursts on impact:
**12%** off an enemy ship (2x a cannonball at the default damage), so a full volley on one ship is 36%.
It then reloads for 14 s. Synced in battles (works on players and bots). Tune it in `src/ship/BowBattery.js`.

**Ember Skiff** (procedural, built from the blueprint & texture atlas in `ArtSource/skiff/atlas.png`, cut by
`tools/build_skiff_textures.py`): a small (~6 m), narrow, banana-curved one-man boat - yellow upper hull over a
red underside, a pointed bow, two cylindrical engines at the stern with spinning fans and shader fire exhaust
(a flickering plume with a white-hot core and ember sparks, `src/ship/skiff/exhaust.js`), one wooden mast with
a white sail and a small flag (an original flame-and-oars emblem drawn by the cutter), a compact deck with a seat.
Its captain (orange hat with two badges, red bead necklace, black shorts and boots) stands tall on deck and
balances: leans into the heel, throws an arm out in turns, breathes. The boat is built at `K` = 0.62 of its
working size round a full-size captain (`skiffShape.js`). It has no sails to trim - the engines always drive
it (`racer: true`) - and it is a race-mode ship (one-man ships only race; it has no cannons).

**Frost Cycle** (procedural; bike parts and ice cut from `ArtSource/frost/atlas.png` by
`tools/build_frost_textures.py`): a vintage step-through bicycle - dark teal double-curved frame, chrome fork and
swept-back bars with black grips and brake levers, sprung leather saddle, chainring, a running chain, fenders, a
lamp - ridden across the sea on a road of ice it freezes under its wheels. Its rider (an original design: grey knit
beanie, curly black hair, round yellow-tinted glasses, long grey-green coat with a thick fur collar, white V-neck,
dark trousers, brown gloves, leather boots) is posed with IK every frame: he pedals, steers, leans into turns, his
coat tails stream back and flutter, and when the bike stops he steps off and stands beside it (and hops back on).
The ice road (`src/ship/frost/iceTrail.js`) is a ribbon laid on the waves under the wheels that thins and fades as it
melts behind, with crystal spikes shooting up along its edges, frost kicked up at the wheels, white cracks across
fresh ice and a soft blue glow under the bike. Nimbler than the skiff, a touch less top speed.

**Smoke Trike** (procedural; paint, treads, rust, canvas, fur and smoke cut from `ArtSource/trike/atlas.png` by
`tools/build_trike_textures.py`): a heavy amphibious military three-wheeler in scratched matte green - big knobby
tyres with star-bolt hubs, riveted fenders with rusty straps, a V-twin, a springer fork with a headlight and tall
ape-hanger bars, an original stencilled "07", and two tall exhaust stacks that billow grey smoke (thicker with the
throttle). Spray flies off the rear tyres in rooster tails and a bow wave peels off the front one. Its rider (an
original design: grey hair slicked back, stubble, white canvas jacket with navy trim and a dark green fur collar,
charcoal vest, navy trousers, black gloves and boots) is posed with IK; his jacket hem flaps in the wind.
The fastest racer flat out, but slow to get going and wide in the turns.

**Race power-ups:** rows of golden orbs float across the lane between the gates. Sail through one and you hold
one attack (one at a time; the orb comes back after 5 s). Press **`Space`** (or `E`) to throw it at the racer in
front of you (the nearest one ahead within 140 m - a red ring marks who you'd hit). The attack depends on your boat:

| Boat | Attack | What it does |
| --- | --- | --- |
| Smoke Trike | 💨 Smoke Bomb | a smoke shell bursts over the target: their whole screen fills with smoke for 5 s (bots slow down, blind) |
| Ember Skiff | 🔥 Flame Shot | a fireball: the target is stunned, dead in the water, for 1.6 s |
| Driftwood Dinghy | 👊 Rocket Punch | the rower's arm stretches out to the target and punches it off its line (knocked aside, slowed, 0.7 s stun) |
| Coffin Boat | 🗡️ Phantom Slash | the rider draws the great sword off his back and swings it; a green crescent of sword-wind leaves on the down-stroke, skims the sea and cuts the target: knocked back, 1.1 s stun |
| Frost Cycle | ❄️ Frost Snare | an ice shard: the sea round the target freezes for 5 s; anyone on the ice (not you) crawls at 40% speed |

Code: `src/game/RacePowerUps.js` (orbs, targeting, projectiles, hits, the smoke overlay; tune it in `PU`). Every
client draws every attack (`fx` message `pu`); the hit is applied by whoever drives the target (the player for their
own boat, the host for its bots). Bots pick up orbs too and throw what they hold once someone is in front of them.

**Coffin Boat** (procedural; wood, gold, sail canvas, velvet, leather and the green flame cut from
`ArtSource/raft/atlas.png` by `tools/build_raft_textures.py`): a narrow coffin-shaped boat of dark weathered wood
with worn gold rails, scrolling side ornaments and straps and a low rail aft; a velvet throne set just in front of a
tall mast whose top and cross-shaped yard end in curling gold horns, a tattered, festooned black sail billowing above
the rider, and two drippy candles on the bow corners burning with eerie green flames that shed embers and green smoke. Its rider (an original design: silver hair in a
tail, charcoal long coat lined with burgundy velvet, black leather gloves and boots) carries a huge black curved
sword on his back - gold crossguard set with blue stones, white-wrapped grip; for Phantom Slash he draws it, swings,
and the green crescent leaves on the down-stroke
lounges on the throne, his gaze sweeping the sea. Well balanced. **Ghost Wind (V):** the usual burst of speed; the
candles roar and the sail fills.

**Driftwood Dinghy** (procedural; oak, straw, canvas and spray cut from `ArtSource/dinghy/atlas.png` by
`tools/build_dinghy_textures.py`): a small double-ended rowing boat of weathered, salt-stained oak - lapped planks,
ribs, floorboards, carved scrolls curling over the stem and sternpost, rope-lashed oarlocks, an iron-hooped barrel in
the stern and a rope-tied canvas sack in the bow. Its rower (an original design: wide straw sun hat with a navy band,
short messy dark hair, white-and-navy striped knit shirt, orange neckerchief, rolled khaki trousers, sandals) pulls
two long oars through a real stroke - sweep, dip, feather - that quickens with speed; the blades splash in and out,
the inside oar holds water in turns and a bow wave peels off the stem. Quickest off the line and the tightest
turner, but the lowest top speed.

**Oar Rush (Driftwood Dinghy only):** press **`V`**: a mighty double stroke throws up a wall of spray and the
same ~1.7x burst for 3 s. Shares `src/ship/FlameBoost.js` (`src/ship/dinghy/sprayFx.js` draws the water).

**Smoke Screen (Smoke Trike only):** press **`V`**: the same ~1.7x burst for 3 s, and the stacks dump a thick wall
of smoke behind the trike. Shares `src/ship/FlameBoost.js` (`src/ship/trike/smokeFx.js` draws the smoke and spray).

**Frost Sprint (Frost Cycle only):** press **`V`**: pedal flat out (the same ~1.7x burst for 3 s as Flame Boost,
9 s recharge) with a ring of ice crystals bursting up round the bike. Shares `src/ship/FlameBoost.js`.

**Flame Boost (Ember Skiff only):** press **`V`**: both engines roar, the exhaust fire grows and the skiff
surges to ~1.7x speed for 3 s, then recharges for 9 s. Synced (others see the big flames). Tune it in
`src/ship/FlameBoost.js` and the skiff's `handling` in `shipTypes.js`.

**Sunfire Cannon (Golden Dawn only):** press **`V`**: the lion's jaw drops open, a cannon slides out of its mouth, charges
for a moment and fires a huge beam ahead (220 m). It locks onto a target in front of you (the sea
monster or an enemy ship; up to 35° up / 20° to the side) and follows the ship as it turns. The
recoil shoves the Golden Dawn backwards. A hit takes 35% off an enemy ship (once per blast) or 70 off
the sea monster. It then recharges for 24 s. Other players see the beam and it can hit them. Tune
it in `src/ship/SunfireCannon.js` (`params`).

**Serpent's Kiss** (procedural, textures cut from `ArtSource/viper` by
`tools/build_viper_textures.py`): a red galleon with a gallery of arched windows down its sides, a
palace deck house crowned by a tiled dome and gold cupola, red serpent sails and a dragon-serpent
figurehead. It is pulled by **two sea serpents** (green scales, cream belly, maroon mane, like
the figurehead) that stand upright out of the water beside the bow, necks arched forward over
it, harnessed with gold chains - they sway and lean into the pull harder the faster you go - and its **side paddle wheels** (in serpent-crested housings) **turn** with its speed. Special: press **`G`** for **Snake Fire** - both serpents breathe
fire ahead for 3 s; everything in the 65 m cone burns (the sea monster, and enemy ships in
battles, ~6% hull per second). Timed: it recharges for 14 s after every use (HUD shows it).
Tune it in `src/ship/SnakeFire.js`.
Second special: press **`V`** for the **Love Beam** - both serpents shoot a glowing pink heart
ahead (aim assist toward a target in front). Whatever it hits is **petrified for 3 s**: an enemy
ship turns to grey stone, stops dead and can't steer, fire or use specials (that player sees a
"Petrified!" countdown); the sea monster freezes mid-attack and can't slam. No damage - it sets
up a broadside. 12 s cooldown. Synced in battles. Tune it in `src/ship/LoveBeam.js`.

**Abyss Diver** (submarine, `Art/models/abyss_diver.fbx`, flag from `ArtSource/abyss`): no sails - it runs on
engines. `W`/`S` set the throttle (stop / half ahead / full ahead, ~13 kn, no wind needed),
`A`/`D` steer, hold **`Z` to dive** and **`X` to surface** (`PgDn`/`PgUp` in any camera mode, max 30 m).
`Q`/`E` fire **torpedoes** from the bow tubes: they run straight just under the surface, do 2.5x
cannonball damage and hit the sea monster where its body meets the water. Submerged (deeper
than a few metres) the waves stop rocking it, cannonballs, lightning and falling fish can't
reach it, enemies lose its name tag and only see its bubble trail, and you see your own sub
as a translucent sonar outline. The HUD shows engine setting and depth.

**In a battle** every captain gets their own ship (name tag + health bar above enemies).
Shoot enemies with your broadsides; the attacker scores a sinking. Two game modes:

- **Last ship standing** (default): every ship has a number of **lives** (1, 2, 3 or 5; host's
  choice). A sunk ship with lives left respawns after 6 s; on its last life it is **out**.
  The round ends when one ship is left (it wins). Players who join mid-round spectate until the
  next one, and bots can't be added mid-round. Starting alone (no other ships) never ends -
  handy for practice.
- **First to N sinkings**: sunk ships always respawn after 6 s; the first captain to the limit
  wins (or endless).

**🏁 Races** (from the Race Mode menu) are their own mode: one-man ships only, on a grid behind the start line.
- **The track:** a closed 60 m lane marked by two lines of red/white buoys (gold every 6th), 8 arch gates
  (striped pillars, a numbered banner; START · FINISH is chequered), and palm islands in the infield and
  round the outside. Layouts: *Lagoon Oval*, *Three-Leaf Clover*, *Serpent Coast*, *Crown Reef*, or
  🎲 a new random one every race (~1.3-1.6 km a lap).
- **Racing:** after a 5 s countdown, sail through every gate in order for the chosen **laps** (1, 2, 3 or 5)
  and back over the line. The next gate glows (ring + light beam). The race bar shows track/lap/gate,
  place, time, an arrow and distance to the next gate, and the standings; a minimap (top left, turns with
  you) shows the lane, islands, gates and every racer. Leave the lane and the rough water slows you to
  ~55%; islands are solid. More than 6 m past the buoys, or sailing the wrong way, for **3 s** puts you
  back on the lane (a warning counts down): at the nearest point before your next gate, facing the right
  way. Hull and cooldowns are kept. Use **`V`** (Flame Boost) on the straights. Each race attack has its
  own sound (ice shimmer/crack, fire roar, rubber stretch + punch, spray hiss, sword swish).
- The sea is calmer in a race (`RACE.calm`: half-height, shorter waves - these are boats, not galleons).
- No cannons and no ram damage; sink (lightning) and you restart just before your last gate. Once the
  winner finishes, the others get 60 s; then the round ends with times and points (1st = number of
  racers, last = 1), and everyone goes back to the race lobby.

When the round is won, everyone sees the winner and the scoreboard, then is taken back to the
lobby automatically after 8 s (or straight away with *Back to lobby*). You're back on the ship
you picked, ready for the next round.

**When you're out** (sunk on your last life):

- **Other real players still fighting:** after a few seconds the camera follows a ship that's
  still in the round. A bar at the bottom shows who you're watching (ship + hull). Switch ships
  with ◀ ▶ on the bar, `←` / `→`, `A` / `D` or `N`.
- **Only bots left fighting** (you're alone with bots, or every other real player is out too):
  a **Your ship has sunk** screen offers:
  - **Spectate** - watch as above.
  - **Take command of a bot** - pick any bot still fighting (shown with its ship and hull) and
    carry on in its ship, from where it is, with its hull and remaining lives. The bot leaves the
    round. Once someone takes over a bot they're fighting again, so the others can only
    spectate.
  - **Play again** (host only) - restart the round right away on your own ship.
  - **Leave battle**.

  While spectating, the bar also has *Take over this ship* (when watching a bot), *Play again*
  and *Options* (reopens that screen).

`Tab` shows the scoreboard, `Esc` opens the menu (Resume / Leave battle). With sea beasts on,
the host's game sends the giant eel after a random ship every so often; everyone sees the same
attack, anyone's cannons can wound it, and its health is shared.

### Playing together

- **Same network (LAN):** run `npm run dev` on one computer. It prints a *Network* address
  (e.g. `http://192.168.1.23:5173`); the main menu shows it as a link with a Copy button. In a lobby
  the host gets an **invite link** (`http://<address>/?join=CODE`, 🔗 Copy invite link): friends who
  open it land on the Join screen with the room code filled in and just press Join. (Windows may ask to allow Node.js through the
  firewall - allow it on private networks.)
- **Over the internet:** `npm run build` then `npm start` runs a single server (port 8080 or
  `PORT`) that serves the game and the rooms; host it somewhere reachable (a cloud VM, or a
  tunnel to your PC) and share that URL. Quickest from your own PC, with
  [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/)
  installed (`winget install Cloudflare.cloudflared`), in two terminals:

  ```
  npm run build
  npm start
  ```
  ```
  cloudflared tunnel --url http://localhost:8080
  ```

  Share the `https://….trycloudflare.com` address it prints. It only works while both are
  running, and the address changes every time the tunnel restarts. If it fails with `429`,
  just run it again. After changing code, `npm run build` and restart `npm start`; players
  only need a normal reload (the server sends `index.html` with `no-cache`).
- **itch.io (hosted):** the game is uploaded to itch.io and the room server runs on its own
  (Render free tier at `piratebattles.onrender.com`, built from `Dockerfile`; Fly.io config kept as an
  always-on alternative). A sleeping free server wakes on the first connect: the game waits up to ~75 s. The itch build connects to `VITE_WS_URL` from `.env.itch`;
  the lobby shows the code with a 📋 *Copy code* button, and friends open the same itch page and
  choose *Join Battle*. Steps: [ITCH_PLAN.md](ITCH_PLAN.md), Phase 3.

The server only accepts pages from localhost and itch.io (env `ALLOWED_ORIGINS` to change), allows
12 connections per IP and 200 rooms, cuts off clients that flood messages, drops connections silent
for 30 s, and answers `/healthz`. Each build carries a protocol number (`server/protocol.js`): a
client from a different build is asked to reload instead of joining.

How it works: `server/rooms.js` is a small WebSocket room server (codes, lobby, relay); it runs
inside the Vite dev server on `/ws` and in `server/index.js`. Each player simulates their own
ship and sends its state 15x per second; other ships are interpolated. Every cannonball is sent
with its exact start point and direction, so all players see the same shots, and the ship that
gets hit applies its own damage. Battles share a server-synced clock, so everyone sees the same
waves.

**Bots:** in the lobby the host can press **🤖 Add bot** to fill seats with computer captains
(a room holds **8 ships**, players and bots together; joining a full room is refused). Each bot
gets a random ship - the host can change it from the dropdown next to its name or remove it
with ✕. The **Bot skill** mod (easy / normal / hard) sets how fast they react, how far they
engage, how accurate they are and how quickly they reload. Bots close in on the nearest ship,
turn broadside and fire with lead (submarine bots point their bow and fire torpedoes), tack
around the wind, keep to the arena, and get sunk, score and respawn like players. They use
cannons only (no G/V specials), but every weapon - including Snake Fire, the Sunfire Cannon, the
bow cannon and the Love Beam - works on them. The host's game simulates the bots; if the host
leaves, the next player takes them over.

## Free-roam islands

Free Roam has three islands to sail to, moor at and explore on foot. The start toast points the way:
*Bubble Archipelago lies dead ahead, Giant's Garden off to port, Canal City to starboard.* Islands are solid to the ship
(you're pushed off the shore, no damage), and a toast names the place you're near.

**A pirate at the helm.** In free roam an original pirate stands at the wheel (green knotted
bandana, long dark hair, loose cream shirt, oxblood waistcoat, striped mustard sash, cuffed boots)
and steers with the ship. He's the character you walk with ashore.

**Docking and going ashore**

- Sail slowly alongside a pier and press **Enter**: the ship glides in, is made fast with mooring
  lines and rides there. **Enter** again casts off.
- Moored, press **E** to go ashore. Ashore: **WASD** walk (camera-relative), **Shift** run,
  **Space** jump, **E** use (board the ship near it, take a bubble bike or a seahorse, a park
  ride or the tide train, get off).
- **Quick exit:** press **X**, or click **⛵ Back to ship [X]** at the bottom of the screen, to go
  straight back to the helm from anywhere on the island (even mid-ride). Then **Enter** to cast off.

**Bubble Archipelago** (around (0, 700))

- 14 giant mangrove groves with numbered trunks, roots, mist and thousands of rising soap bubbles.
  Walkable groves: 41 (the pier, *GR 41 · BERTH*), 42 (shops), 35 (Harbour Grill), 33 (Bubble Park),
  34 (the Bubble Dome stage), 13 (the rip-off bar), 1 (the auction house) and 24; the rest are scenery.
- Arched root bridges join the walkable groves: 41-42, 41-35, 42-13, 13-1, 35-33, 1-24.
- **Bubble bikes** parked around the groves: press E to ride one across the water between groves.
- **Bubble Park** has three rides you can board with E at their signs: a **Ferris wheel**, a
  **swing ride** and a **roller coaster** (a loop with the station at its lowest point; the cars
  speed up going down and slow on the climbs). The rides stand clear of the trees and roots.

**Giant's Garden** (around (950, 150)), laid out from a top-down map

- A wide, uneven oval of prehistoric jungle (tree ferns and cycads) with a sandy beach all round.
- **Two sea-serpent skull hills**: long bone domes lying side by side on the same slant, each with
  a row of dark arched holes down both flanks (the bigger ones face the arena) and a ridge of spines.
- **The giants' arena** is the meadow between the skulls. **Torvald** (blue, sword) and **Bram**
  (red, axe, the heavier build) duel there for 90 s, walk back to their camps when the **Hourly
  Volcano** erupts, rest by their fires for 22 s, then walk back in and fight again. It's a show:
  they never hurt you or the ship. Each camp has a big fire, a log seat, meat on a spit and bones.
- **8 reddish volcanoes** around the coast; the big one in the east is the Hourly Volcano (lava,
  smoke, a screen shake and a toast when it erupts). A **lake** lies in the north-east (water: you
  can't walk into it).
- **Wax Sculptor's candle ring**: a three-tier wax cake with drips, a spinning crown throwing wax
  mist and a striped candle. Three captives stand half coated in wax on its second tier, facing the
  trail: **Zoro** (in the middle, in a wide stance with a sword raised in each hand and a third in
  his teeth), **Nami** and **Vivi**.
- **Wax Sculptor's house** with a "W" over the door and tea laid out on the porch.
- Trails run from the **landing pier** on the west shore to the arena, and on to the house and the
  cake (the cake trail bends round the east end of the second skull and passes Bram's camp).

**Canal City** (around (-1000, 250), to starboard of the start)

- The City of Water, built like a giant fountain. A lower town of canals and quays rings a
  **great stone wall** 32 m high, with seven numbered dock buttresses (1-7) and crane arms
  leaning out from the top. Four **waterfalls** pour out of arches in the wall. Above the wall,
  **Main Street** runs round the wall top beside its canal. From there a steep **cone of
  red-roofed houses** climbs to a stone **drum** with arched windows. Water chutes run down the
  cone. On the summit plaza is the **Great Fountain**: a wide basin, three bowls each spilling a
  glassy dome of water, and a tall water spire. Place names: Lower Town, Main Street, Upper
  Town, The Great Fountain.
- **Getting up:**
  - Grand stairs climb the wall at the north, south and south-east (by the landing).
  - Stairs climb the drum at the north and south.
  - Two ring streets circle the cone: one just above Main Street and one halfway up.
  - Stone arch bridges cross the canals, the fall canals and the chutes.
- **seahorses:** hire one at the **Seahorse Rentals** (by the canal next to the landing; there's
  a little bull in the shop's tank) or find one waiting in the canals. E to ride. Bulls only swim:
  canals, the open sea round the city, and the **water ramp** that climbs from the ring canal to
  the Main Street canal. Bulls can also swim **up the waterfalls**: up the falling water, through the arch and a tunnel in the wall into the Main Street canal, and on up the chutes on the cone. E again hops off when you're beside a quay.
- **Grand Shipyard** headquarters (clock tower, arcade, the company sign) in the lower town,
  looking out over **Dock 1**: a dry dock with a ship being built on the slipway, two
  turning cranes and the *DOCK 1* gate.
- **Tide Station** and the **Tide Train**: a steam locomotive with paddle wheels and three coaches
  that waits at the station, then runs a 1.4 km loop of track on pillars out over the sea and back
  (about 1¾ minutes). Board the open observation car with E while it's in; E gets off.
- **Scrapper's House**, out on its own grassy islet: a green gabled house with side wings, a big
  purple-blue tiled onion dome with two turrets and gold portholes, a yellow crescent-moon horn
  on top and the yellow *SCRAPPER ★ HOUSE* sign. Segmented robot arms stand on the left; a turning
  lattice windmill and a big disc on wooden scaffolding stand on the right. A plank walkway
  leads out from the south-west quay. Behind the house the islet becomes **Scrap Island**, a
  mound of wrecked hulls, masts, crates and an old crane.
- Moor at the **Canal City landing** pier on the east side.

## Adding a ship model

Put the `.glb` in `Art/models/` and add an entry to `SHIP_TYPES` in `src/ship/shipTypes.js`:
file, which top-level object (`node`), which way the bow points (`bow`), length in metres,
waterline (fraction of the model height above the keel) and cannons per side. At load the
game measures the model's deck and hull width by raycasting, so cannonball hits, fish landing
on deck, lightning (strikes the highest points) and buoyancy all work without hand-tuning.

## Controls

**Islands (free roam):** `Enter` dock / cast off alongside a pier · `E` go ashore when moored, and
ashore: board the ship, ride a bubble bike, a seahorse, a park ride or the tide train, get off · `WASD` walk (or swim a bull), `Shift` run,
`Space` jump · `X` (or the *Back to ship* button) quick exit straight back aboard.

**Crew repairs (passive healing):** when your hull hasn't lost any health for a few seconds,
the crew starts patching the ship up and it regenerates steadily to 100% - you'll see little
hammer sparks and wood chips on deck, and the health bar reads *🔧 repairing* and glows. Any
damage (cannonballs, lightning, fish, poison ticks, fire, specials) stops the repairs and
restarts the wait. A wreck (0%) isn't repaired. Speeds: slow 0.4%/s after 6 s, **normal
0.8%/s after 4 s** (default, about 48% a minute), fast 1.5%/s after 3 s, or off. Battles use the host's *Crew repairs*
mod (bots repair too); free roam uses Ocean settings → Ship → *crew repairs*. Code:
`src/ship/CrewRepair.js`.

**Handling:** the wheel answers quickly and centres itself when you let go; a hard turn bleeds
some speed (the rudder drags), you keep a little steerage even when slow, and a ship *in irons*
(pointing into the wind) still makes way at about a third of full speed instead of stopping dead. Tunables (`turnRate`,
`turnResponse`, `turnDrag`, `accel`, `decel`) live in `ShipController.params`; turn rate, turn
response and acceleration are also in Ocean settings → Ship.

**Ship collisions:** ships no longer sail through each other. Every hull is a capsule at the
waterline; touching ships are pushed apart, lose the speed that drives into the other, and a
glancing blow swings them off. A knock faster than ~1.6 m/s is a **ram**: both ships take hull
damage from the closing speed (up to 16%), but the ship whose **bow** did the hitting takes only
about a third - so ramming someone broadside is a real attack (and counts as the kill if it sinks
them). Deep subs, wrecks and a Storm Leap ship in the air pass over/under. Code:
`src/ship/ShipCollisions.js`.

**Ship specials at a glance**

| Ship | `G` | `V` | Other |
|------|-----|-----|-------|
| Red Tempest | - | Dread Aura: 100 m red dome, stuns ships 4 s, 15% damage (25 s) | - |
| Golden Dawn | Storm Leap: hold to charge, leap up to 300 m (20 s) | Sunfire Cannon: beam from the lion's mouth, 50% (30 s) | - |
| Crimson Sovereign | - | Bow Cannon: huge exploding ball, 30% direct / 12% splash (20 s) | - |
| Serpent's Kiss | Snake Fire: 3 s fire cone, ~6%/s (18 s) | Love Beam: hearts petrify 3 s (15 s) | - |
| Queen's Melody | - | Soul Siphon: a volley of music notes steals 15% hull from the nearest enemy in 170 m and heals 15% (20 s) | - |
| Black Requiem | - | Black Hole: a 100 m dark vortex drags every enemy ship toward you for 4.5 s, then 15% to every ship still inside (30 s) | - |
| Abyss Diver | - | Tide Grip: a 100 m dome lifts every enemy ship ~18 m and drops it, 15% (25 s) | `Z`/`X` dive/surface, `Q`/`E` torpedoes |

The ship panel (bottom right) shows each special's state and recharge countdown.

**Sailing** (camera in Follow mode; arrow keys and `,` `.` work in every camera mode)

| Key | Action |
|-----|--------|
| W / S (↑ / ↓) | more / less sail: furled, half, full |
| A / D (← →) | turn the wheel to port / starboard (it re-centres when released) |
| Q / E (`,` / `.`) | fire port (left) / starboard (right) broadside, 4 s reload |

Speed depends on sail and the wind angle: fastest on a beam reach, and slowest straight
into the wind (in irons). The wind blows the same way as the waves (Ocean settings → Waves →
wind direction). The panel at the bottom right shows speed, sails, rudder, point of sail, a wind
arrow relative to the bow, and gun reload.

**Weather:** pick a template under Ocean settings → Weather → *weather*, or press `T` to cycle:

| Template | What happens |
|----------|--------------|
| Clear skies | calm sea, no rain or lightning |
| Thunderstorm (default) | dark sky, rain, rough seas, pink lightning |
| Cotton Candy Storm | pastel pink/blue candy-floss clouds, pink sprinkle rain, slow glossy **pink slime** sea, pink lightning; **ship speed and turning are halved** |
| Fish Storm | murky green storm; **koi, sharks and poisonous pufferfish rain from the sky**, and a **giant sea eel** attacks |

In either storm some strikes hit a masthead: pink sparks there and the hull loses 3% (health bar
at the top). At 0% the ship is wrecked (sails furl, guns silent) until you press **Enter** to
repair. Thunder and rain are synthesized and start after your first click or key press. The
Weather panel also has intensity, strikes per minute, chance to hit the ship, damage per hit,
sound, and test strike buttons. Templates live in `src/weather/presets.js`.

**Fish Storm details**

- Fish fall around the ship; some land on deck and flop about before sliding overboard.
  Koi: 0.5% hull. Shark: 4%. Pufferfish: 1% plus **poison** (0.6%/s for 6 s; the health bar
  turns striped green/purple and shows the time left).
- The **sea eel** attacks every 22-45 s: a pulsing **red ring** marks a random spot near the
  ship, then it rears up and slams down. Damage is area-of-effect: up to 15% at the centre,
  less toward the edge of the 16 m ring, nothing outside it - so sail out of the ring!
  The impact shakes the camera and knocks the ship over.
- The eel has **200 health** (red SEA SERPENT bar at the top while it is out of the water).
  Each **cannonball hit does 10** and flashes it red. Health carries over between attacks, so
  you can wear it down over several appearances. At 0 it dies (thrashes, goes limp, sinks) and
  returns at full health after 90 s. When it is within a broadside's arc (60 deg, 160 m) the
  guns **aim at it automatically**, leading for gravity.
- Keys: `M` summon the sea monster, `B` fish burst (both work in any weather).
- Ocean settings -> **Fish Storm** has every setting: fish per minute, the koi / shark /
  pufferfish mix, chance to land on deck, damage of each fish, poison strength and duration,
  monster on/off, attack interval, splash radius, max damage, aim spread, warning time,
  max health, cannonball damage, respawn time, live health readout, revive/kill buttons, plus buttons to drop each fish on deck, cure poison, clear fish and summon
  the monster. Creature textures: `tools/gen_fish_textures.py` -> `Art/textures/fish/`.

**Camera:** `C` cycles Follow ship → Free orbit → Fly, `F` goes to fly mode and back, `R` resets, `H` hides help.

**Sound:** `K` turns all sound on/off (saved). Cannons, explosions, splashes, hits, specials, sinking, the race
countdown, power-ups and results all have synthesized sounds, placed left/right and fading with distance.

**In a web page (itch.io):** game keys never scroll the page; if you click outside the game a
*Click to keep playing* card appears (held keys are released); the ⛶ button (top left) toggles fullscreen.
Public builds show the settings panel collapsed and without the dev-only GLB export / Debug tools.

**First visit / settings:** a *How to play* card opens the first time (and from the main menu's ❔ button).
The main menu's **Graphics** picker sets Low / Medium / High, or Auto (default): Auto steps down a level
if the game runs under ~40 fps while you play. Low/Medium lower the render resolution, the ocean mesh
and the rain; switching changes the ocean mesh, so it reloads the page.
- Follow: drag to look around the ship, mouse wheel to zoom. The camera turns with the ship (toggle in Ship settings).
- Free orbit: drag rotate, right-drag pan, wheel zoom, WASD move, Q/E down/up, Shift fast.
- Fly: click to capture the mouse, WASD fly, Q/E down/up, Esc to release.

## Layout

```
Art/                 what the game ships, served from the site root (/textures/...)
  textures/          WebP textures the game loads (made from ArtSource/textures by tools/optimize_textures.py)
  models/            abyss_diver.glb (meshopt-compressed); "Export ship .glb" also writes here in dev
ArtSource/           masters, NOT shipped in the build
  textures/          PNG masters: every texture tool writes here
    (root)           water_normal.png, foam.png (tools/gen_textures.py)   fx/ smoke, flash (tools/gen_fx_textures.py)
    tempest/ dawn/ sovereign/ viper/ melody/ requiem/ abyss/   per-ship textures (tools/build_<ship>_textures.py)
    ship/            older procedural ship textures (tools/gen_ship_textures.py), no longer used
  tempest/ dawn/ sovereign/ viper/ melody/ requiem/ abyss/     reference sheets + texture atlases the tools cut from
  emblems_original/  original flags/sail emblems, recoloured by tools/recolor_emblems.py
  models/            abyss_diver.fbx (source of the GLB), pirate_ship.glb (an old ship export)
src/
  main.js            scene setup + main loop
  ocean/WaveField.js Gerstner waves on the CPU: getHeight(x,z,t), getNormal(x,z,t)
  ocean/Ocean.js     camera-following ocean mesh + material
  ocean/shaders/     ocean vertex (waves) and fragment (reflection, scattering, foam) shaders
  sky/               procedural sky dome, sun + lights (shared with ocean reflections)
  controls/          orbit / fly camera rig
  ship/PirateShip.js the player ship: builds every part, floats it on the waves, runtime API
  ship/hull.js       hull shell, decks, castles, rails      ship/shape.js  hull dimensions
  ship/parts.js      sails, flags, cannons, wheel, rigging, props
  ship/materials.js  ship materials                         ship/exportShip.js  GLB export
  ship/ShipController.js  sailing model + keyboard input + firing
  fx/Effects.js      muzzle flash, cannon smoke, cannonballs, splashes
  weather/Storm.js   thunderstorm: sky/sea/fog, strike scheduling, ship damage
  weather/Lightning.js  pink branching bolts      weather/Rain.js  GPU rain streaks
  weather/StormAudio.js synthesized thunder + rain
  fx/ShipSong.js     the Queen's Melody's singing: lyric bubbles, music notes, synthesized "ship ship"
  weather/presets.js weather templates (clear, thunderstorm, cotton candy, fish storm)
  creatures/FishStorm.js  falling fish, deck landings, poison, sea monster attacks
  creatures/SeaMonster.js giant eel (warning ring, rise, slam, AOE, cannon hits)
  creatures/fishModels.js koi, shark, pufferfish models
  net/Net.js         client connection + server clock sync
  game/Multiplayer.js  battle session: remote ships, shots, hits, sinking, respawn/elimination, spectating, sea beasts
  game/RemoteShip.js other players' ships (interpolated) + name tags
  game/BotShip.js    computer-controlled ships (simulated by the host)
  ui/Menu.js         title menu, join, lobby + mods, pause, scoreboard, results, sunk screen + spectate bar
  ui/HowToPlay.js    first-visit controls card       ui/Quality.js  graphics quality (Low/Medium/High/Auto)
  audio/Sfx.js       synthesized sound effects (sfx.play(name, pos)), K mute
  ship/mergeStatic.js  merges a ship's static parts (fewer draw calls)
  ship/shipTypes.js  selectable ships, GLB loading, measured hull shapes
  ship/dawn/        the Golden Dawn: hull shape, materials, builder (buildDawn.js)
  ship/serpents.js   the Serpent's Kiss's standing serpents
  ship/SnakeFire.js  Snake Fire breath    ship/StormLeap.js  Golden Dawn's Storm Leap
  ship/LoveBeam.js   Love Beam hearts (petrify)
  ship/SunfireCannon.js the Golden Dawn's Sunfire Cannon beam
  ship/BowCannon.js  the Crimson Sovereign's giant bow cannon
  ship/DreadAura.js  the Red Tempest's Dread Aura
  ship/SoulSiphon.js  the Queen's Melody's Soul Siphon
  ship/BlackHole.js  the Black Requiem's Black Hole (dark vortex that drags ships in)
  ship/TideGrip.js   the Abyss Diver's Tide Grip (blue dome; ships inside float up and drop)
  ship/CrewRepair.js passive hull regen (crew repairs) for players and bots
  world/World.js     free-roam islands: build, active island, colliders, heightAt, place names, events
  world/Docking.js   Enter to dock / cast off, mooring lines, E to go ashore
  world/canvasTex.js canvas textures (bark, grass, planks, stone, stripes, dots, signs)
  world/sabaody/     Sabaody.js (groves, bridges, walk areas), landmarks.js (auction house, bar, shops,
                     Harbour Grill, park + rides, stage, pier, bridges, bubble bike), Bubbles.js (instanced bubbles)
  world/littlegarden/ LittleGarden.js (map layout, terrain, jungle, skulls, volcanoes, lake, camps, cake,
                     wax house, pier, the giants' duel), Giant.js (Torvald / Bram), WaxFigures.js (the
                     captives on the cake), Puffs.js (instanced smoke / lava / sparks / wax / fire)
  world/water7/      Water7.js (wall, cone, drum, waterfalls, canals, water ramp, bridges, houses, landing, bulls, queries),
                     buildings.js (Grand Shipyard, Dock 1, Tide Station, Scrapper's House, bull shop, bridges,
                     Great Fountain, Scrap Island junk), SeaTrain.js (track + train + ride), yagara.js (bull)
  crew/Pirate.js     the free-roam pirate (helm / idle / walk / sit / ride poses)
  crew/OnFoot.js     walking ashore, bubble bikes, swimming seahorses, park rides / tide train, X quick exit
  ship/ShipCollisions.js ship-to-ship collisions and ramming (capsule hulls)
  ship/sovereign/          the Crimson Sovereign: hull shape, materials, builder (buildSovereign.js)
  ship/viper/         the Serpent's Kiss: hull shape, materials, builder (buildViper.js)
  ship/melody/         the Queen's Melody: hull shape, materials, builder (buildMelody.js), 3D bow pieces (melodyBow.js)
  ship/requiem/        the Black Requiem: hull + log shape, materials, builder (buildRequiem.js), 3D skull figurehead (requiemBow.js)
  ship/loft.js       generic hull lofting (hull shell, painted bands, decks, bulkheads)
  (submarine handling lives in ship/ShipController.js + PirateShip.update: depth, torpedoes)
  ui/gui.js          tweak panel        ui/ShipHud.js  ship status panel
server/rooms.js      multiplayer room server         server/index.js  standalone server (npm start)
server/protocol.js   PROTOCOL version shared by client and server (bump on breaking changes)
tools/               texture tools (Python: numpy + Pillow), optimize_textures.py, recolor_emblems.py,
                     zip-dist.mjs (itch zip)
Dockerfile, fly.toml hosting the room server on Fly.io (or any Docker host)
.env.itch            VITE_WS_URL for the itch.io build
ITCH_PLAN.md         itch.io release plan and status
```

## The pirate ship

Styled after the reference in `ArtSource/tempest/`: honey-wood hull with red swirl bands, a red
horned dragon figurehead, gold medallions and cream crescent scrolls on the bow, three masts with
red/white striped sails and a big Jolly Roger main sail (sail_jolly.png), crossed-sword Jolly Rogers at the main
masthead and stern, striped and swallowtail pennants, arched stern windows with gold scrollwork,
red/white balustrades, lanterns, potted palms, 6 cannons per side in iron gun ports.

The yards brace round automatically toward the wind (`ship.setBrace(angle)`).

To change the art: edit the reference atlas (or the crop boxes in
`tools/build_tempest_textures.py`), run `python tools/build_tempest_textures.py`, and reload.

Ship-local axes: **+Z bow, +X port, -X starboard, +Y up**, waterline at y = 0. About 30 m hull,
41 m with bowsprit, 27 m tall.

Runtime API (for the upcoming controls):

```js
ship.position / ship.rotation.y   // drive these: location + heading (the body bobs on its own)
ship.setSailAmount(0..1)          // furl/unfurl
ship.setRudder(radians)           // rudder + helm wheel spin
ship.setWind(localAngle, 0..1)    // flag direction + how full the sails are
ship.setBrace(radians)            // swing the yards round the masts
ship.fireBroadside('port' | 'starboard')  // recoil animation
ship.health / ship.damage(pct, cause, point) / ship.repair() / ship.onDamage(fn)
ship.parts.cannons.port[i].userData.muzzle // Object3D at each muzzle, for smoke/flash/cannonballs
```

## Floating objects

`WaveField` runs the same wave math as the GPU, so anything can ride the waves:

```js
const y = waves.getHeight(x, z, time);
const n = waves.getNormal(x, z, time);
```
The floating crates in `main.js` (Debug → "floating test crates") show how. For the ship, sample
several points under the hull (bow, stern, port, starboard) to get its height, pitch and roll.
