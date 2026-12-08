import { setupEmbed } from './ui/Embed.js';
import { quality, LEVELS } from './ui/Quality.js';
import * as THREE from 'three';
import { sfx } from './audio/Sfx.js';

// loading screen (index.html #loading): follows every texture/model load until the first batch is in
{
  const el = document.getElementById('loading');
  const bar = document.getElementById('loading-bar');
  const txt = document.getElementById('loading-text');
  const lm = THREE.DefaultLoadingManager;
  lm.onProgress = (_url, loaded, total) => {
    bar.style.width = `${Math.round((loaded / total) * 100)}%`;
    txt.textContent = `Loading ${loaded} / ${total}`;
  };
  const hide = () => {
    if (!el.isConnected || el.classList.contains('done')) return;
    el.classList.add('done');
    setTimeout(() => el.remove(), 600);
    lm.onProgress = lm.onLoad = () => {};
  };
  lm.onLoad = hide;
  setTimeout(hide, 20000); // never block the game on a stuck download
}
import { WaveField } from './ocean/WaveField.js';
import { Ocean } from './ocean/Ocean.js';
import { Sky } from './sky/Sky.js';
import { CameraRig } from './controls/CameraRig.js';
import { createGui } from './ui/gui.js';
import { PirateShip } from './ship/PirateShip.js';
import { ShipController } from './ship/ShipController.js';
import { Effects } from './fx/Effects.js';
import { ShipHud } from './ui/ShipHud.js';
import { Storm } from './weather/Storm.js';
import { FishStorm } from './creatures/FishStorm.js';
import { Net } from './net/Net.js';
import { Multiplayer } from './game/Multiplayer.js';
import { Menu } from './ui/Menu.js';
import { loadShipModels } from './ship/shipTypes.js';
import { StormLeap } from './ship/StormLeap.js';
import { SnakeFire } from './ship/SnakeFire.js';
import { LoveBeam } from './ship/LoveBeam.js';
import { SunfireCannon } from './ship/SunfireCannon.js';
import { BowCannon } from './ship/BowCannon.js';
import { BowBattery } from './ship/BowBattery.js';
import { FlameBoost } from './ship/FlameBoost.js';
import { DreadAura } from './ship/DreadAura.js';
import { BlackHole } from './ship/BlackHole.js';
import { TideGrip } from './ship/TideGrip.js';
import { SoulSiphon } from './ship/SoulSiphon.js';
import { ShipSong } from './fx/ShipSong.js';
import { CrewRepair } from './ship/CrewRepair.js';
import { ShipCollisions } from './ship/ShipCollisions.js';
import { SHIP_TYPES } from './ship/shipTypes.js';
import { World } from './world/World.js';
import { Pirate } from './crew/Pirate.js';
import { Docking } from './world/Docking.js';
import { OnFoot } from './crew/OnFoot.js';

// ---------- renderer / scene / camera
// graphics quality (ui/Quality.js): antialias and the ocean grid are fixed at load, the rest is live
const renderer = new THREE.WebGLRenderer({ antialias: quality.settings.antialias, powerPreference: 'high-performance' });
quality.attach(renderer); // pixel ratio + size
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.3, 60000);

// ---------- world
const waves = new WaveField();
const sky = new Sky();
const ocean = new Ocean(waves, sky, renderer, { resolution: quality.settings.oceanRes });
scene.add(sky, ocean);

let time = 0;
const waterHeightAt = (x, z) => waves.getHeight(x, z, time);

// ---------- the player's ship
const ship = new PirateShip(renderer);
scene.add(ship);
ship.showGhost = true; // see your own submarine through the water

// ---------- floating test crates: shows how a ship will ride the waves later
const buoys = new THREE.Group();
buoys.visible = false;
const crateMat = new THREE.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.85 });
for (let i = 0; i < 5; i++) {
  const crate = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), crateMat);
  crate.userData.anchor = new THREE.Vector2(Math.cos(i * 1.3) * (22 + i * 6), Math.sin(i * 1.3) * (22 + i * 6));
  buoys.add(crate);
}
scene.add(buoys);
const UP = new THREE.Vector3(0, 1, 0);
const _n = new THREE.Vector3();
const _q = new THREE.Quaternion();
function updateBuoys(dt) {
  if (!buoys.visible) return;
  for (const c of buoys.children) {
    const { x, y: z } = c.userData.anchor;
    c.position.set(x, waterHeightAt(x, z) + 0.35, z);
    waves.getNormal(x, z, time, _n, 1.0);
    _q.setFromUnitVectors(UP, _n);
    c.quaternion.slerp(_q, 1 - Math.exp(-dt * 4));
  }
}

// ---------- camera controls + HUD
const hud = document.getElementById('hud');
const MODE_NAMES = { follow: 'Follow ship', orbit: 'Free orbit', fly: 'Fly' };
const rig = new CameraRig(camera, renderer.domElement, {
  followTarget: ship,
  onModeChange(mode) {
    document.getElementById('mode').textContent = MODE_NAMES[mode];
    for (const m of Object.keys(MODE_NAMES)) {
      document.getElementById(`help-${m}`).style.display = m === mode ? '' : 'none';
    }
  },
});

// ---------- sailing + cannon fire
const effects = new Effects(scene, waves);
const controller = new ShipController(ship, waves, effects, rig);

// ---------- weather: thunderstorm with pink lightning that can strike the ship
const fish = new FishStorm({ scene, ship, waves, effects, renderer, controller, camera });
const storm = new Storm({ scene, sky, ocean, waves, ship, effects, camera, renderer, controller, fish });
const shipHud = new ShipHud(controller, storm, fish);
quality.onChange((level, auto) => {
  storm.rain.setIntensity(storm.rain.intensity ?? 0); // redraw with the new rain density
  if (auto) shipHud.toast(`Graphics lowered to ${LEVELS[level].label} to keep things smooth`, 3);
});
// sounds: positioned from the camera; our own ship's hits are "in your ear"
sfx.setListener(camera);
ship.onDamage(({ amount, cause }) => { if (amount >= 1 && cause !== 'poison') sfx.play('hit', null, { volume: Math.min(1, 0.5 + amount / 20) }); });
fish.onMessage = (t) => shipHud.toast(t, 3);
// Dawn's Storm Leap: hold G to charge, release to leap forward
const burst = new StormLeap({ scene, ship, controller, effects, waves, renderer });
burst.onShake = (k) => { fish.shake = Math.max(fish.shake, k); };
shipHud.burst = burst;
// Perfume Viper's Snake Fire: press G, the serpents breathe fire ahead
const snakeFire = new SnakeFire({ scene, ship, controller, effects, fish });
shipHud.fire = snakeFire;
// ...and the Love Beam: press V, the serpents shoot hearts that petrify what they hit
const loveBeam = new LoveBeam({ ship, controller, effects });
shipHud.heart = loveBeam;
// ...and the Dawn's Sunfire Cannon: press V, a cannon slides out of the lion's mouth and fires a beam
const sunfire = new SunfireCannon({ scene, ship, controller, effects, fish });
shipHud.sunfire = sunfire;
// ...and the Crimson Sovereign's bow cannon: press V, one huge exploding cannonball
const bowCannon = new BowCannon({ ship, controller, effects });
shipHud.bow = bowCannon;
// ...and the Iron Admiral's Bow Battery: press V, three heavy chasers fire a fanned volley
const battery = new BowBattery({ ship, controller, effects });
shipHud.battery = battery;
// ...and the Ember Skiff's Flame Boost: press V, the engines roar and it surges ahead
const boost = new FlameBoost({ ship, controller, effects });
shipHud.boost = boost;
// ...and the Red Tempest's Dread Aura: press V, a red dome bursts out and stuns ships nearby
const aura = new DreadAura({ scene, ship, controller, effects, fish });
shipHud.aura = aura;
// ...and the Black Requiem's Black Hole: press V, darkness spreads and drags every ship nearby in
const blackHole = new BlackHole({ scene, ship, controller, effects, fish, waves });
shipHud.blackHole = blackHole;
// ...and the Polar Tang's Tide Grip: press V, a blue dome spreads, ships inside float up and drop
const room = new TideGrip({ scene, ship, controller, effects, fish });
shipHud.room = room;
// ...and the Queen's Melody's Soul Siphon: press V, steal 5% life from the nearest enemy
const soul = new SoulSiphon({ scene, ship, controller, effects, fish });
shipHud.soul = soul;
soul.onMessage = (t) => shipHud.toast(t, 2.5);
// the Queen's Melody sings "ship ship" as it sails: lyric bubbles, music notes, a little voice
const shipSong = new ShipSong({ scene, camera });
shipSong.own = ship;
// passive healing: the crew repairs the hull once it hasn't been hit for a few seconds
const repair = new CrewRepair({ ship, effects });
repair.freeRate = 'normal';            // free roam speed (Ocean settings -> Ship)
shipHud.repair = repair;
burst.onLaunch = (info) => mp.active && net.send('fx', {
  kind: 'burst', p: [info.start.x, info.start.z], d: [info.dir.x, info.dir.z], dist: info.dist, dur: info.duration,
});
controller.aimAt = (from, dir) => fish.aimPoint(from, dir); // cannons aim at the sea monster

const gui = createGui({ waves, ocean, sky, rig, buoys, ship, controller, storm, fish, shipSong, repair });

// ---------- game modes: 'menu' (title screen) | 'free' (free roam) | 'mp' (multiplayer battle)
const net = new Net();
const mp = new Multiplayer({ scene, renderer, ship, controller, effects, fish, storm, waves, hud: shipHud, net });
mp.burst = burst; // shows other players' Storm Leap blasts
mp.fire = snakeFire;
snakeFire.onBreathe = (dur) => mp.active && net.send('fx', { kind: 'fire', dur });
snakeFire.onBurned = (owner) => { mp.lastAttacker = owner; };
mp.heart = loveBeam;
mp.rig = rig; // spectating after elimination
mp.sunfire = sunfire;
sunfire.onFire = (aim) => mp.active && net.send('fx', { kind: 'sunfire', aim });
sunfire.onHit = (owner) => { mp.lastAttacker = owner; };
mp.bow = bowCannon;
mp.battery = battery;
mp.boost = boost;
mp.aura = aura;
mp.blackHole = blackHole;
mp.tideGrip = room;
mp.soul = soul;
// ships bump into each other instead of sailing through; a hard knock is a ram (hull damage)
const collisions = new ShipCollisions({ effects });
collisions.bodies = () => {
  const list = [{
    id: mp.active ? mp.id : 'local', ship, controller, velocity: controller.velocity, owned: true,
    damage: (amount, point, by) => {
      if (mp.race) return; // racing: skiffs bump and bounce off, no hull damage
      if (mp.active && by) mp.lastAttacker = by;
      ship.damage(amount, 'ram', point);
    },
  }];
  if (mp.active) {
    for (const r of mp.remotes.values()) {
      list.push({
        id: r.id, ship: r.ship, controller: r.controller, velocity: r.velocity, owned: !!r.isBot,
        damage: r.isBot && !mp.race ? (amount, point, by) => r.damage(amount, 'ram', point, by) : null,
      });
    }
  }
  return list;
};
// ---------- free-roam islands (world/) and the pirate at the helm (crew/)
const world = new World(scene, { quality });
const pirate = new Pirate();
// island happenings: eruptions get a toast, a giant's blow shakes the camera - if you're close enough to see it
world.onEvent = (kind, text, pos, strength = 1, island) => {
  if (game.mode !== 'free') return;
  const focus = onFoot.active ? (onFoot.riding ?? pirate).getWorldPosition(new THREE.Vector3()) : ship.position;
  const d = Math.hypot(focus.x - pos.x, focus.z - pos.z);
  if (kind === 'erupt' && d < island.radius + 500) shipHud.toast(text, 4);
  if (kind === 'erupt' && d < island.radius) fish.shake = Math.max(fish.shake, 0.5);
  if (kind === 'clash' && d < 160) fish.shake = Math.max(fish.shake, strength * 0.35 * (1 - d / 160));
};
collisions.statics = () => world.colliders();
const docking = new Docking({ scene, ship, controller, world, isFree: () => game.mode === 'free', paused: () => menu.paused });
docking.onChange = (state, dock) => {
  if (state === 'moored') shipHud.toast(`⚓ Made fast at ${dock.name}`, 3);
  if (state === 'sea' && dock) shipHud.toast('⛵ Cast off! Fair winds.', 2.5);
};
const onFoot = new OnFoot({ scene, pirate, world, rig, camera, ship, say: (t) => docking.say(t), onToast: (t, s) => shipHud.toast(t, s) });
docking.blocked = () => onFoot.active;
docking.onAshore = () => {
  // step onto the pier beside the ship, facing the grove
  const d = docking.dock, b = docking.berth(d);
  onFoot.start(d.pierStart.x + b.fx * b.along, d.pierStart.z + b.fz * b.along, b.heading + Math.PI, { dock: d });
};
onFoot.onBoard = () => { onFoot.stop(); shipHud.toast('🚢 Back aboard', 2); };
const _wheelPos = new THREE.Vector3();
let pirateShipType = null;
/** Stand the pirate behind the wheel of big ships (racers carry their own rider; GLB ships have no deck wheel). */
function placePirate() {
  if (onFoot.active) return; // ashore: OnFoot moves him
  if (pirateShipType === ship.type && pirate.parent === ship.body) return;
  pirateShipType = ship.type;
  pirate.removeFromParent();
  const def = SHIP_TYPES.find((t) => t.id === ship.type);
  const wheel = ship.parts?.wheel;
  if (!def || def.racer || def.kind === 'model' || !wheel?.parent) return;
  ship.body.updateMatrixWorld(true);
  ship.body.worldToLocal(wheel.getWorldPosition(_wheelPos));
  pirate.position.set(_wheelPos.x, _wheelPos.y - 1.25, _wheelPos.z - 0.75);
  pirate.rotation.set(0, 0, 0);
  pirate.scale.setScalar(1);
  pirate.pose = 'helm';
  ship.body.add(pirate);
}
let placeName = null;
function updateWorld(dt) {
  world.update(dt, time);
  if (game.mode !== 'free' && onFoot.active) onFoot.stop();
  onFoot.setVisible(world.active);
  docking.update(dt);
  onFoot.update(dt, time, waterHeightAt);
  const shipPanel = document.getElementById('shiphud');
  if (shipPanel) shipPanel.style.visibility = onFoot.active ? 'hidden' : ''; // sails/rudder mean nothing ashore
  if (game.mode === 'free') {
    const focus = onFoot.active ? (onFoot.riding ?? pirate).getWorldPosition(_wheelPos) : ship.position;
    const here = world.placeAt(focus.x, focus.z);
    if (here !== placeName) { placeName = here; if (here) shipHud.toast(`🫧 ${here}`, 3); }
  }
  placePirate();
  if (pirate.parent && !onFoot.active) pirate.animate(dt, time, { heel: ship.body.rotation.z, turn: THREE.MathUtils.clamp((controller.rudder ?? 0) / 35, -1, 1), speed: Math.abs(controller.speed ?? 0) });
}
collisions.onRam = (b, amount) => { if (b.ship === ship) fish.shake = Math.max(fish.shake, Math.min(1, 0.35 + amount / 15)); };
repair.rate = () => (mp.active ? mp.settings.regen ?? 'normal' : repair.freeRate);
soul.targets = () => (mp.active ? mp.soulTargets() : []);
shipSong.ships = () => (mp.active ? [...mp.remotes.values()].map((r) => r.ship) : []);
soul.onCast = (target) => mp.active && net.send('fx', { kind: 'soul', target });
soul.onSteal = (target, owner) => mp.applySoul(target, owner === 'local' ? mp.id : owner);
aura.onFire = () => mp.active && net.send('fx', { kind: 'aura' });
aura.onHit = (owner) => { mp.lastAttacker = owner; };
blackHole.onFire = () => mp.active && net.send('fx', { kind: 'blackhole' });
boost.onFire = () => mp.active && net.send('fx', { kind: 'boost' });
room.onFire = () => mp.active && net.send('fx', { kind: 'room' });
room.onHit = (owner) => { mp.lastAttacker = owner; shipHud.toast(`Tide Grip! ${mp.nameOf(owner)} lifted your ship out of the sea!`, 2.5); };
room.onLand = () => { fish.shake = Math.max(fish.shake, 0.8); };
blackHole.onHit = (owner) => { mp.lastAttacker = owner; shipHud.toast(`Black Hole! ${mp.nameOf(owner)} is dragging you into the darkness!`, 2.5); };
aura.stunnedShips = () => (mp.active ? [...mp.remotes.values()].filter((r) => r.auraStunned && r.ship.visible).map((r) => r.ship) : []);
const r3 = (v) => v.toArray().map((x) => +x.toFixed(3));
battery.onFire = (i, pos, dir) => mp.active && net.send('fire', { side: 'bow', i, p: r3(pos), d: r3(dir), v: r3(controller.velocity), kind: 'battery' });
bowCannon.onFire = (pos, dir) => mp.active && net.send('fire', { side: 'bow', i: 0, p: r3(pos), d: r3(dir), v: r3(controller.velocity), kind: 'big' });
loveBeam.onFire = (pos, dir) => mp.active && net.send('fx', { kind: 'heart', p: pos.toArray().map((v) => +v.toFixed(2)), d: dir.toArray().map((v) => +v.toFixed(4)) });
const game = { mode: 'menu', orbit: 0 };
// inside the itch.io iframe: no page scrolling from game keys, focus-lost card, fullscreen button
setupEmbed({ playing: () => game.mode !== 'menu' });
const HUD_IDS = ['hud', 'shiphud', 'health'];
const setHudVisible = (on) => HUD_IDS.forEach((id) => (document.getElementById(id).style.display = on ? '' : 'none'));
const setHelp = (battle) => {
  document.getElementById('help-world').style.display = battle ? 'none' : '';
  document.getElementById('help-battle').style.display = battle ? '' : 'none';
};

function resetShip() {
  onFoot.stop();
  docking.reset();
  ship.position.set(0, 0, 0);
  ship.rotation.y = 0;
  Object.assign(controller, { heading: 0, speed: 0, yawRate: 0, rudder: 0, sail: 0.5, sailTarget: 0.5 });
  controller.velocity.set(0, 0, 0);
  ship.repair();
  ship.sink = 0;
  Object.assign(controller, { depth: 0, depthTarget: 0 });
  ship.depth = 0;
  ship.divePitch = 0;
  burst.reset();
  burst.cooldownLeft = 0;
  snakeFire.reset();
  loveBeam.reset();
  sunfire.reset();
  bowCannon.reset();
  battery.reset();
  boost.reset();
  aura.reset();
  blackHole.reset();
  room.reset();
  soul.reset();
  repair.reset();
  controller.frozen = 0;
  ship.setPetrified(false);
  ship.float.initialised = false;
  fish.curePoison();
  fish.clear();
  shipHud.wreckText = null;
}

function enterMenu() {
  game.mode = 'menu';
  world.setActive(false);
  ship.repair(); // the title-screen ship is always afloat
  ship.sink = 0;
  shipHud.wreckText = null;
  controller.setEnabled(false);
  controller.sailTarget = 0.5;
  setHudVisible(false);
  gui.hide();
  menu.togglePause(false);
  menu.showScoreboard(false);
  storm.setPreset('thunder');
  fish.params.monster = false;
  fish.setActive(false);
  if (fish.monster.active) fish.monster.flee();
}

function startFreeRoam() {
  game.mode = 'free';
  world.setActive(true);
  resetShip();
  shipHud.toast("🫧 Bubble Archipelago lies dead ahead · 🦕 Giant's Garden off to port · ⛲ Canal City to starboard", 5);
  controller.setEnabled(true);
  setHudVisible(true);
  setHelp(false);
  gui.show();
  storm.setPreset('thunder');
  fish.params.monster = true;
  fish.monsterTimer = 20;
  rig.setMode('follow');
  rig.reset();
}

function startBattle() {
  game.mode = 'mp';
  world.setActive(false);
  menu.hide();
  setHudVisible(true);
  gui.hide(); // the host's mods decide the world in a battle
  setHelp(true);
  rig.setMode('follow');
  rig.reset();
}

const menu = new Menu({
  net, mp,
  onFreeRoam: startFreeRoam,
  onExitToMenu: () => enterMenu(),
  // the title-screen ship is the one you picked; it's also the ship you sail
  onShipChange: (id) => { if (ship.type !== id) { ship.setType(id); ship.showGhost = true; resetShip(); } },
});
loadShipModels()
  .then(() => menu.shipsReady())
  .catch((e) => console.error('Could not load ship models', e));
net.on('start', () => startBattle()); // Multiplayer.begin() has already set the battle up

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (game.mode === 'menu') return;
  if (e.code === 'Escape' && !e.repeat) {
    menu.togglePause(undefined, { multiplayer: game.mode === 'mp' });
    controller.setEnabled(!menu.paused && !(game.mode === 'mp' && mp.sinking));
  }
  if (e.code === 'Tab' && game.mode === 'mp') {
    e.preventDefault();
    menu.showScoreboard(true);
  }
  if (e.code === 'KeyH') hud.classList.toggle('hidden');
  if (e.code === 'KeyK' && !e.repeat) shipHud.toast(sfx.toggleMute() ? '🔇 Sound off (K)' : '🔊 Sound on (K)', 1.5);
  if (game.mode !== 'free') return; // world tweaks are free-roam only
  if (e.code === 'KeyT' && !e.repeat) shipHud.toast(`Weather: ${storm.cycle()}`, 2);
  if (e.code === 'KeyM' && !e.repeat) fish.summonMonster();
  if (e.code === 'KeyB' && !e.repeat) fish.burst(20);
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Tab') menu.showScoreboard(false);
});

enterMenu();

// ---------- loop
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  storm.setResolution(window.innerWidth, window.innerHeight);
  burst.setResolution(window.innerWidth, window.innerHeight);
});

const timer = new THREE.Timer();
renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  const rawDt = timer.getDelta();
  const dt = Math.min(rawDt, 0.1);
  if (game.mode !== 'menu' && !menu.paused) quality.sample(rawDt); // Auto quality watches the frame rate
  // battles share one clock so every player sees the same waves
  time = game.mode === 'mp' && mp.active ? mp.gameTime() : time + dt;

  controller.update(dt);
  ship.update(dt, time, waves);
  mp.update(dt, time);
  if (game.mode !== 'menu') collisions.update(dt);
  if (game.mode === 'menu') {
    // title screen: slow cinematic orbit around the ship
    game.orbit += dt * 0.06;
    camera.position.set(ship.position.x + Math.cos(game.orbit) * 58, 17, ship.position.z + Math.sin(game.orbit) * 58);
    // on wide screens the menu sits on the left, so frame the ship on the right
    const wide = camera.aspect > 4 / 3 && window.innerWidth >= 900;
    const toShip = new THREE.Vector3(ship.position.x - camera.position.x, 0, ship.position.z - camera.position.z).normalize();
    const right = new THREE.Vector3(-toShip.z, 0, toShip.x);
    camera.lookAt(ship.position.x - right.x * (wide ? 20 : 0), 9, ship.position.z - right.z * (wide ? 20 : 0));
  } else {
    rig.update(dt, waterHeightAt);
  }
  if (fish.shake > 0 && rig.mode !== 'fly') { // sea monster impact
    const k = fish.shake * fish.shake * 0.03;
    camera.rotateX((Math.random() - 0.5) * k);
    camera.rotateZ((Math.random() - 0.5) * k);
  }
  ocean.material.uniforms.uTime.value = time; // shared with sky uniforms
  ocean.update(camera);
  sky.update(camera, time);
  updateBuoys(dt);
  updateWorld(dt);
  effects.update(dt, time);
  storm.update(dt, time);
  fish.update(dt, time);
  burst.update(dt, time);
  snakeFire.update(dt);
  loveBeam.update(dt);
  sunfire.update(dt);
  bowCannon.update(dt);
  battery.update(dt);
  boost.update(dt);
  aura.update(dt, time);
  blackHole.update(dt, time);
  room.update(dt, time);
  soul.update(dt);
  shipSong.update(dt);
  if (game.mode !== 'menu') repair.update(dt);
  shipHud.update(dt);
  menu.updateBattle(); // sunk screen / spectate bar

  renderer.render(scene, camera);
});

// handy for debugging from the browser console
Object.assign(window, { scene, camera, waves, ocean, sky, ship, controller, effects, rig, storm, fish, net, mp, menu, game, world, pirate, docking, onFoot, burst, snakeFire, loveBeam, sunfire, bowCannon, battery, boost, aura, blackHole, room, soul, shipSong, repair, collisions });
