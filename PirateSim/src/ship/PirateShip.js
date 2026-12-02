import * as THREE from 'three';
import {
  HALF_LENGTH, QUARTERDECK_START, FORECASTLE_START, mainDeck, gunwale, hullX, floorAt, sOf,
} from './shape.js';
import { buildHullGeometry, buildHullBands, buildDecks, buildRails } from './hull.js';
import {
  RopeBuilder, squareSail, applySailShape, createFlag, animateFlag, createCannon,
  createGunport, createWheel, createLantern, createBarrel, createCrate, createCapstan, createAnchor, spar,
  createFigurehead, createCrescent, createPalm,
} from './parts.js';
import { createShipMaterials } from './materials.js';
import { mergeStatic } from './mergeStatic.js';
import { shipType, RED_FORCE_HULL } from './shipTypes.js';
import { buildDawn } from './dawn/buildDawn.js';
import { buildSovereign } from './sovereign/buildSovereign.js';
import { buildViper } from './viper/buildViper.js';
import { buildMelody } from './melody/buildMelody.js';
import { buildRequiem } from './requiem/buildRequiem.js';
import { buildWarden } from './warden/buildWarden.js';
import { buildSkiff } from './skiff/buildSkiff.js';
import { buildFrost } from './frost/buildFrost.js';
import { buildTrike } from './trike/buildTrike.js';
import { buildDinghy } from './dinghy/buildDinghy.js';
import { buildRaft } from './raft/buildRaft.js';
import { SerpentTeam } from './serpents.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SIDES = [1, -1]; // +1 = port (+X), -1 = starboard (-X)

// Square-rigged masts (Red Hair layout). Heights are metres above the waterline.
const MASTS = [
  {
    name: 'foremast', z: 6.45, top: 22.5, platform: 12.0,
    flag: { mat: 'flagStripes', w: 2.6, h: 2.5 },
    yards: [
      { y: 12.4, w: 12.5, sail: { top: 11.6, bot: 12.8, h: 7.0, billow: 1.3, mat: 'sailStriped' } },
      { y: 19.3, w: 9.5, sail: { top: 9.0, bot: 11.2, h: 6.4, billow: 1.1, mat: 'sailPlainB' } },
    ],
  },
  {
    name: 'mainmast', z: -0.75, top: 28, platform: 14.2, crowsNest: 24.4,
    yards: [
      { y: 14.6, w: 14.0, sail: { top: 12.8, bot: 14.0, h: 9.6, billow: 1.7, mat: 'sailEmblem' } },
      { y: 22.4, w: 11.5, sail: { top: 10.8, bot: 13.2, h: 7.2, billow: 1.2, mat: 'sailPlain' } },
    ],
  },
  {
    name: 'mizzenmast', z: -10.8, top: 21, platform: 12.6,
    flag: { mat: 'flagSwallow', w: 2.6, h: 1.9 },
    yards: [
      { y: 13.0, w: 10.0, sail: { top: 9.2, bot: 10.4, h: 5.6, billow: 1.0, mat: 'sailStripedB' } },
      { y: 18.2, w: 7.5, sail: { top: 7.0, bot: 8.8, h: 4.6, billow: 0.8, mat: 'sailPlainB' } },
    ],
  },
];

const CANNON_STATIONS = [-0.4, -0.22, -0.04, 0.14, 0.32, 0.5];

/** Point on the hull skin at (s, y), pushed `out` metres outward, plus the yaw that faces outward. */
function onHull(s, y, side, out = 0.05) {
  const hx = hullX(s, y);
  const slope = (hullX(s + 0.01, y) - hullX(s - 0.01, y)) / (0.02 * HALF_LENGTH);
  const yaw = side > 0 ? Math.atan(slope) : Math.PI - Math.atan(slope);
  return { pos: V(side * (hx + out), y, s * HALF_LENGTH), yaw };
}

/**
 * Procedural three-masted pirate ship, styled after ArtSource/tempest.
 *
 * Hierarchy (all named, so they can be found with getObjectByName or exported to GLB):
 *   PirateShip (root: position x/z + heading)  <- drive this from the player controls
 *     body (bobbing: height, pitch, roll from the waves)
 *       hull, hull_bands, decks, rails, bow (figurehead, medallions, crescents), stern,
 *       masts/<mast>/<mast>_yard<i> (yard + sail, braced together), flags/*, rigging,
 *       cannons/cannon_port_0..5, cannon_starboard_0..5 (each has barrel + muzzle),
 *       helm/wheel, rudder, lanterns/*, props/* (palms, barrels, crates...)
 *
 * Local axes: +Z bow, +X port, +Y up. Waterline at y = 0.
 */
// stone copies of materials (cached), for the Love Beam petrify effect
const stoneCache = new WeakMap();
function stoneMaterial(m) {
  if (!m || m.transparent && m.opacity < 0.5) return m;
  let s = stoneCache.get(m);
  if (s) return s;
  s = m.clone();
  if (s.color) s.color.setRGB(0.78, 0.77, 0.74);
  if (s.emissive) s.emissive.setRGB(0, 0, 0);
  if ('metalness' in s) s.metalness = 0;
  if ('roughness' in s) s.roughness = 0.95;
  s.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float g = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = vec3(0.35 + 0.6 * g) * vec3(1.0, 0.98, 0.94); }`);
  };
  s.customProgramCacheKey = () => 'stone' + m.type;
  stoneCache.set(m, s);
  return s;
}

export class PirateShip extends THREE.Group {
  /** type: a SHIP_TYPES id ('tempest', 'dawn', ...). Model ships must be loaded first (loadShipModels). */
  constructor(renderer, type = 'tempest') {
    super();
    this.name = 'PirateShip';
    this.renderer = renderer;
    this.mats = createShipMaterials(renderer);

    this.body = new THREE.Group();
    this.body.name = 'body';
    this.add(this.body);

    this.sailAmount = 1;
    this.windFill = 1;
    this.heel = 0; // extra roll (radians) from turning, set by the controller
    this.maxHealth = 100;
    this.health = 100;
    this.damageListeners = [];

    // floating state
    this.float = { y: 0, pitch: 0, roll: 0, vy: 0, initialised: false };
    this.setType(type);
  }

  /**
   * Rebuild this ship as another type, in place (same object, so everything holding a
   * reference to it - controller, camera, weather, multiplayer - keeps working).
   */
  setType(type) {
    const def = shipType(type);
    if (def.kind === 'model' && !def.asset) throw new Error(`Ship model "${def.id}" is not loaded yet`);
    this.type = def.id;
    this.def = def;
    // clear the old ship (shared model geometry is left alone)
    this.parts?.dispose?.(); // things a ship keeps outside its body (the Frost Cycle's ice road)
    for (const child of [...this.body.children]) {
      child.traverse((o) => { if (o.isMesh && !o.userData.sharedGeometry) o.geometry.dispose(); });
      this.body.remove(child);
    }
    this.parts = { sails: [], braces: [], flags: [], mastheads: [], cannons: { port: [], starboard: [] }, lanterns: [] };
    this.ghost = null;
    this.petrified = false;
    if (this.serpents) { this.remove(this.serpents); this.serpents = null; }
    this.depth = 0;       // metres below the surface (submarines)
    this.air = 0;         // metres above the water (storm leap flight)
    this.divePitch = 0;   // nose up/down while changing depth
    this.showGhost = false;

    if (def.kind === 'model') this.#buildModel(def);
    else if (def.builder === 'dawn') buildDawn(this);
    else if (def.builder === 'sovereign') buildSovereign(this);
    else if (def.builder === 'viper') buildViper(this);
    else if (def.builder === 'melody') buildMelody(this);
    else if (def.builder === 'requiem') buildRequiem(this);
    else if (def.builder === 'warden') buildWarden(this);
    else if (def.builder === 'skiff') buildSkiff(this);
    else if (def.builder === 'frost') buildFrost(this);
    else if (def.builder === 'trike') buildTrike(this);
    else if (def.builder === 'dinghy') buildDinghy(this);
    else if (def.builder === 'raft') buildRaft(this);
    else this.#buildTempest();
    // sea serpents harnessed to the bow (they swim harder the faster the ship goes)
    if (def.serpents) {
      this.serpents = new SerpentTeam(this);
      this.add(this.serpents);
      this.parts.mouths = this.serpents.mouths;
    }
    this.float.initialised = false;
  }

  #buildTempest() {
    this.hull = RED_FORCE_HULL;
    this.ropes = new RopeBuilder();
    this.#buildHull();
    this.#buildBow();
    this.#buildMasts();
    this.#buildCannons();
    this.#buildStern();
    this.#buildDeckDetails();
    this.body.add(this.ropes.build(this.mats.rope, 'rigging'));

    this.body.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

    // fewer draw calls: merge everything that never moves (keeps yards, flags, guns, helm, rudder separate)
    const p = this.parts;
    const dynamic = new Set([...p.braces, ...p.flags.map((f) => f.pivot), ...p.cannons.port, ...p.cannons.starboard, p.wheel, p.rudder]);
    this.mergeStats = mergeStatic(this.body, dynamic);
  }

  /** A GLB ship: the model itself + gameplay parts (cannons, masthead markers, rudder/helm pivots). */
  #buildModel(def) {
    const { template, hull, mastheads } = def.asset;
    this.hull = hull;
    const model = template.clone(true);
    model.name = `${def.id}_model`;
    this.body.add(model);

    // weapons: submarines get one forward-facing torpedo tube each side of the bow;
    // ships get cannons along both sides at deck height, barrels poking out over the rail
    const group = new THREE.Group();
    group.name = 'cannons';
    this.body.add(group);
    const n = def.submarine ? 0 : def.cannonsPerSide ?? 4;
    if (def.submarine) {
      for (const sd of SIDES) {
        const sideName = sd > 0 ? 'port' : 'starboard';
        const s = 0.8, y = 0.6;
        const tube = new THREE.Group(); // invisible: same shape as a cannon so firing/recoil code works
        tube.name = `torpedo_tube_${sideName}`;
        tube.position.set(sd * Math.max(0.6, hull.halfWidth(s, y) * 0.6), y, s * hull.halfLength);
        tube.rotation.y = -Math.PI / 2; // local +X (the muzzle direction) -> forward
        const carriage = new THREE.Group();
        const barrel = new THREE.Group();
        const muzzle = new THREE.Object3D();
        muzzle.position.set(2.5, 0, 0);
        barrel.add(muzzle);
        carriage.add(barrel);
        tube.add(carriage);
        Object.assign(tube.userData, { side: sideName, index: 0, recoil: 0, muzzle, barrel, carriage, torpedo: true });
        group.add(tube);
        this.parts.cannons[sideName].push(tube);
      }
    }
    for (const sd of n ? SIDES : []) {
      const sideName = sd > 0 ? 'port' : 'starboard';
      for (let i = 0; i < n; i++) {
        const s = -0.45 + (0.85 * i) / Math.max(1, n - 1);
        const y = hull.floor(s);
        const hx = hull.halfWidth(s, y + 0.6);
        const slope = (hull.halfWidth(s + 0.02) - hull.halfWidth(s - 0.02)) / (0.04 * hull.halfLength);
        const cannon = createCannon(this.mats, `cannon_${sideName}_${i}`);
        cannon.position.set(sd * Math.max(0.6, hx - 1.25), y, s * hull.halfLength);
        cannon.rotation.y = sd > 0 ? Math.atan(slope) : Math.PI - Math.atan(slope);
        Object.assign(cannon.userData, { side: sideName, index: i, recoil: 0 });
        group.add(cannon);
        this.parts.cannons[sideName].push(cannon);
      }
    }

    // lightning targets
    for (const [i, p] of mastheads.entries()) {
      const head = new THREE.Object3D();
      head.name = `masthead_${i}`;
      head.position.copy(p);
      this.body.add(head);
      this.parts.mastheads.push(head);
    }
    // paddle wheels (cut out of the mesh at load): spin with the ship's speed
    if (def.paddleWheels) {
      this.parts.paddleWheels = def.paddleWheels.map((_, i) => model.getObjectByName(`paddle_wheel_${i}`)).filter(Boolean);
      this.wheelRadius = def.paddleWheels[0].radius * def.asset.modelScale;
    }
    // a flag on the highest point (the sub's antenna / a mast top)
    if (def.flag && mastheads.length) {
      if (!def.flagMat) {
        const t = new THREE.TextureLoader().load(import.meta.env.BASE_URL + def.flag);
        t.colorSpace = THREE.SRGBColorSpace;
        def.flagMat = new THREE.MeshStandardMaterial({ name: `${def.id}_flag`, map: t, side: THREE.DoubleSide, roughness: 0.9 });
      }
      const top = mastheads.reduce((a, b) => (b.y > a.y ? b : a));
      const pivot = new THREE.Group();
      pivot.position.copy(top).add(new THREE.Vector3(0, -0.2, 0));
      pivot.rotation.y = -Math.PI / 2;
      const flag = createFlag(3.0, 2.0, def.flagMat, `${def.id}_flag`);
      pivot.add(flag);
      this.body.add(pivot);
      this.parts.flags.push({ pivot, mesh: flag });
    }
    // submarines: a translucent "sonar" copy drawn through the water when submerged (own sub only)
    if (def.submarine) {
      this.ghost = model.clone(true);
      this.ghost.name = 'sonar_ghost';
      const gm = new THREE.MeshBasicMaterial({ color: 0x7ff0ff, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
      this.ghost.traverse((o) => { if (o.isMesh) { o.material = gm; o.renderOrder = 5; } });
      this.ghost.visible = false;
      this.ghostMat = gm;
      this.body.add(this.ghost);
    }
    // the model's rudder / wheel aren't separate parts: invisible pivots keep the API working
    this.parts.rudder = new THREE.Object3D();
    this.parts.wheel = new THREE.Object3D();
    this.body.add(this.parts.rudder, this.parts.wheel);
  }

  // ---------------------------------------------------------------- hull
  #buildHull() {
    const m = this.mats;
    const hull = new THREE.Mesh(buildHullGeometry(), m.hull);
    hull.name = 'hull';
    this.body.add(hull, buildHullBands(m), buildDecks(m), buildRails(m));

    // rudder (pivot at the stern post; rotate .rotation.y to steer)
    const rudder = new THREE.Group();
    rudder.name = 'rudder';
    rudder.position.set(0, 0, -HALF_LENGTH - 0.05);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.6, 1.3), m.redPaint);
    blade.position.set(0, -0.1, -0.62);
    rudder.add(blade);
    this.body.add(rudder);
    this.parts.rudder = rudder;
  }

  // ---------------------------------------------------------------- bow carvings
  #buildBow() {
    const m = this.mats;
    const bow = new THREE.Group();
    bow.name = 'bow';
    this.body.add(bow);

    // red dragon figurehead rising out of the stem
    const fig = createFigurehead(m, 7.4, 1.1, 11);
    fig.position.set(0, 2.0, HALF_LENGTH - 0.35);
    bow.add(fig);
    this.parts.figurehead = fig;

    // red cutwater down the stem below the neck
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.6, 0.9), m.redPaint);
    stem.position.set(0, 0.9, HALF_LENGTH + 0.05);
    stem.rotation.x = -0.35;
    bow.add(stem);

    for (const side of SIDES) {
      // gold medallion on the bow
      const med = onHull(0.83, mainDeck(0.83) - 0.15, side, 0.06);
      const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.8), m.medallion);
      disc.position.copy(med.pos);
      disc.rotation.y = med.yaw + Math.PI / 2;
      disc.name = 'bow_medallion';
      bow.add(disc);

      // cream crescent scroll curling above it
      const cr = onHull(0.9, mainDeck(0.9) + 1.5, side, 0.3);
      const crescent = createCrescent(m, 1.35);
      crescent.position.copy(cr.pos);
      crescent.rotation.y = cr.yaw + Math.PI / 2;
      bow.add(crescent);

      // gold scrollwork along the forecastle wall
      const sc = onHull(0.76, gunwale(0.76) - 0.75, side, 0.05);
      const scroll = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.64), m.goldScroll);
      scroll.position.copy(sc.pos);
      scroll.rotation.y = sc.yaw + Math.PI / 2;
      bow.add(scroll);
    }
  }

  // ---------------------------------------------------------------- masts, sails, rigging
  #buildMasts() {
    const m = this.mats;
    const ropes = this.ropes;
    const masts = new THREE.Group();
    masts.name = 'masts';
    const flags = new THREE.Group();
    flags.name = 'flags';
    this.body.add(masts, flags);

    const addFlag = (pos, w, h, mat, name) => {
      const pivot = new THREE.Group();
      pivot.name = `${name}_pivot`;
      pivot.position.copy(pos);
      pivot.rotation.y = -Math.PI / 2; // fly toward the bow (wind from astern)
      const flag = createFlag(w, h, mat, name);
      pivot.add(flag);
      flags.add(pivot);
      this.parts.flags.push({ pivot, mesh: flag });
    };

    for (const cfg of MASTS) {
      const s = sOf(cfg.z);
      const base = floorAt(s) - 0.2;
      const z = cfg.z;
      const g = new THREE.Group();
      g.name = cfg.name;
      masts.add(g);

      g.add(spar(V(0, base, z), V(0, cfg.platform + 1.4, z), 0.42, 0.32, m.mastLower, `${cfg.name}_lower`));
      g.add(spar(V(0, cfg.platform - 0.6, z), V(0, cfg.top, z), 0.25, 0.13, m.mastUpper, `${cfg.name}_top`));
      const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.2, 0.2, 14), m.honeyWood);
      plat.position.set(0, cfg.platform, z);
      plat.name = `${cfg.name}_platform`;
      const platRim = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.07, 6, 24), m.redPaint);
      platRim.rotation.x = Math.PI / 2;
      platRim.position.set(0, cfg.platform + 0.1, z);
      g.add(plat, platRim);
      // lightning (and later anything else) hits here
      const head = new THREE.Object3D();
      head.name = `${cfg.name}_masthead`;
      head.position.set(0, cfg.top + 0.3, z);
      g.add(head);
      this.parts.mastheads.push(head);

      if (cfg.crowsNest) {
        const nest = new THREE.Group();
        nest.name = 'crows_nest';
        nest.position.set(0, cfg.crowsNest, z);
        const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.7, 0.14, 12), m.honeyWood);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.07, 6, 20), m.redPaint);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.9;
        nest.add(floor, ring);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 5), i % 2 ? m.whitePaint : m.redPaint);
          post.position.set(Math.cos(a) * 0.85, 0.45, Math.sin(a) * 0.85);
          nest.add(post);
        }
        g.add(nest);
      }

      // yards + square sails, grouped so the whole yard can be braced round the mast
      for (const [i, y] of cfg.yards.entries()) {
        const brace = new THREE.Group();
        brace.name = `${cfg.name}_yard${i}`;
        brace.position.set(0, y.y, z);
        g.add(brace);
        brace.add(spar(V(0, 0, 0.34), V(y.w / 2, 0, 0.34), 0.17, 0.08, m.mastUpper, `${cfg.name}_yard${i}_p`));
        brace.add(spar(V(0, 0, 0.34), V(-y.w / 2, 0, 0.34), 0.17, 0.08, m.mastUpper, `${cfg.name}_yard${i}_s`));
        const rig = new THREE.Group();
        rig.name = `${cfg.name}_sail${i}`;
        rig.position.set(0, 0.05, 0.48);
        const sail = squareSail(y.sail.top, y.sail.bot, y.sail.h, y.sail.billow, m[y.sail.mat], `${cfg.name}_sail${i}_canvas`);
        rig.add(sail);
        brace.add(rig);
        this.parts.sails.push({ rig, mesh: sail });
        this.parts.braces.push(brace);
        // lifts: yard tips up to the mast (move with the yard)
        const lifts = new RopeBuilder();
        const up = Math.min(3, cfg.top - 0.3 - y.y);
        for (const sd of SIDES) lifts.add(V(sd * y.w / 2, 0, 0.34), V(0, up, 0), 0.03);
        brace.add(lifts.build(m.rope, `${cfg.name}_yard${i}_lifts`));
      }

      // lower shrouds with ratlines (rope ladders) down to the rails
      for (const sd of SIDES) {
        const tops = [], foots = [];
        for (const o of [-2.2, -1.4, -0.6, 0.2]) {
          const cz = z + o;
          const cs = sOf(cz);
          const gy = gunwale(cs);
          foots.push(V(sd * (hullX(cs, gy) + 0.12), gy, cz));
          tops.push(V(sd * 0.95, cfg.platform - 0.1, z + o * 0.25));
        }
        for (let k = 0; k < tops.length; k++) {
          ropes.add(foots[k], tops[k], 0.045);
          if (k > 0) ropes.ratlines(foots[k - 1], tops[k - 1], foots[k], tops[k]);
        }
        // topmast shrouds
        const tt = [], tb = [];
        for (const o of [-0.5, 0, 0.5]) {
          tb.push(V(sd * 1.25, cfg.platform + 0.1, z + o));
          tt.push(V(sd * 0.14, cfg.top - 1.6, z));
        }
        for (let k = 0; k < tt.length; k++) {
          ropes.add(tb[k], tt[k], 0.035);
          if (k > 0) ropes.ratlines(tb[k - 1], tt[k - 1], tb[k], tt[k]);
        }
        // backstay
        const bz = Math.max(z - 6, -HALF_LENGTH + 0.5), bs = sOf(bz), bg = gunwale(bs);
        ropes.add(V(sd * 0.14, cfg.top - 1, z), V(sd * (hullX(bs, bg) + 0.1), bg, bz), 0.035);
      }

      // masthead pennant / flag
      if (cfg.flag) {
        g.add(spar(V(0, cfg.top - 0.2, z), V(0, cfg.top + 1.0, z), 0.07, 0.05, m.mastWood, `${cfg.name}_flagpole`));
        addFlag(V(0, cfg.top + 0.95, z + 0.05), cfg.flag.w, cfg.flag.h, m[cfg.flag.mat], `${cfg.name}_flag`);
      }
    }

    // ---- stays: forward ones run down to the dragon's neck
    const fore = MASTS[0], main = MASTS[1], miz = MASTS[2];
    const neckHigh = V(0, 7.6, HALF_LENGTH + 0.6), neckLow = V(0, 5.6, HALF_LENGTH + 0.2);
    ropes.add(V(0, fore.top - 1, fore.z), neckHigh, 0.045);
    ropes.add(V(0, fore.platform + 0.3, fore.z), neckLow, 0.05);
    ropes.add(V(0, main.platform + 0.3, main.z), V(0, mainDeck(sOf(fore.z)) + 0.6, fore.z - 0.6), 0.05);
    ropes.add(V(0, main.top - 1, main.z), V(0, fore.platform + 1.2, fore.z), 0.04);
    ropes.add(V(0, miz.top - 1.5, miz.z), V(0, main.platform + 0.5, main.z), 0.04);

    // ---- Jolly Rogers: main masthead and stern staff
    masts.add(spar(V(0, main.top - 0.2, main.z), V(0, main.top + 1.6, main.z), 0.08, 0.05, m.mastWood, 'main_flagpole'));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), m.gold);
    ball.position.set(0, main.top + 1.7, main.z);
    masts.add(ball);
    addFlag(V(0, main.top + 1.55, main.z + 0.05), 5.6, 4.1, m.flag, 'jolly_roger_main');

    const gS = gunwale(-1);
    const staffBase = V(0, gS - 0.2, -HALF_LENGTH - 0.3), staffTop = V(0, gS + 4.2, -HALF_LENGTH - 0.9);
    masts.add(spar(staffBase, staffTop, 0.09, 0.06, m.mastWood, 'ensign_staff'));
    addFlag(staffTop.clone().add(V(0, -0.15, 0)), 3.0, 2.2, m.flag, 'jolly_roger_stern');
  }

  // ---------------------------------------------------------------- cannons
  #buildCannons() {
    const m = this.mats;
    const group = new THREE.Group();
    group.name = 'cannons';
    this.body.add(group);
    for (const sd of SIDES) {
      const sideName = sd > 0 ? 'port' : 'starboard';
      CANNON_STATIONS.forEach((s, i) => {
        const y = mainDeck(s);
        const axisY = y + 0.62;
        const { pos, yaw } = onHull(s, axisY, sd, 0);
        const cannon = createCannon(m, `cannon_${sideName}_${i}`);
        cannon.position.set(pos.x - sd * 1.2, y, pos.z);
        cannon.rotation.y = yaw;
        cannon.userData.side = sideName;
        cannon.userData.index = i;
        cannon.userData.recoil = 0;
        group.add(cannon);
        this.parts.cannons[sideName].push(cannon);

        const port = createGunport(m);
        port.position.set(pos.x, axisY - 0.02, pos.z);
        port.rotation.y = yaw;
        group.add(port);
      });
    }
  }

  // ---------------------------------------------------------------- stern
  #buildStern() {
    const m = this.mats;
    const g = new THREE.Group();
    g.name = 'stern';
    this.body.add(g);
    const zt = -HALF_LENGTH - 0.06;
    const md = mainDeck(-1);
    const gS = gunwale(-1);

    // arched great-cabin windows across the transom
    for (const x of [-2.0, 0, 2.0]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.55), m.windowArch);
      win.position.set(x, md + 1.15, zt);
      win.rotation.y = Math.PI;
      win.name = 'stern_window';
      g.add(win);
    }
    // gold scrollwork band above the windows
    const scroll = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.85), m.goldScroll);
    scroll.position.set(0, md + 2.35, zt);
    scroll.rotation.y = Math.PI;
    g.add(scroll);

    // scrollwork on the stern quarters (sides of the quarterdeck)
    for (const side of SIDES) {
      const q = onHull(-0.86, gunwale(-0.86) - 0.85, side, 0.05);
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.7), m.goldScroll);
      sc.position.copy(q.pos);
      sc.rotation.y = q.yaw + Math.PI / 2;
      g.add(sc);
      const w = onHull(-0.66, mainDeck(-0.66) + 1.5, side, 0.05);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.05), m.windowWide);
      win.position.copy(w.pos);
      win.rotation.y = w.yaw + Math.PI / 2;
      g.add(win);
    }

    // lanterns on the stern corners and a big one on a bracket
    const lanterns = new THREE.Group();
    lanterns.name = 'lanterns';
    g.add(lanterns);
    const corner = hullX(-1, gS) - 0.25;
    for (const [x, y, z, n] of [[corner, gS + 1.0, zt - 0.1, 'lantern_port'], [-corner, gS + 1.0, zt - 0.1, 'lantern_starboard'], [0, gS + 1.6, zt - 0.6, 'lantern_stern']]) {
      const l = createLantern(m, n);
      l.position.set(x, y, z);
      lanterns.add(l);
      this.parts.lanterns.push(l);
    }
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.7), m.iron);
    bracket.position.set(0, gS + 2.15, zt - 0.3);
    lanterns.add(bracket);
  }

  // ---------------------------------------------------------------- deck details
  #buildDeckDetails() {
    const m = this.mats;
    const props = new THREE.Group();
    props.name = 'props';
    this.body.add(props);
    const at = (obj, x, z, yOff = 0, rotY = 0) => {
      obj.position.set(x, floorAt(sOf(z)) + yOff, z);
      obj.rotation.y = rotY;
      props.add(obj);
      return obj;
    };

    // helm on the quarterdeck
    const helm = createWheel(m);
    at(helm, 0, -8.6);
    this.parts.wheel = helm.userData.wheel;

    at(createCapstan(m), 0, -4.6);

    // cargo
    at(createBarrel(m), 1.3, 1.4);
    at(createBarrel(m), 0.65, 1.9);
    at(createBarrel(m), -1.3, 1.6);
    at(createBarrel(m), 1.6, -13.2);
    at(createCrate(m), -1.2, 8.3, 0, 0.2);
    at(createCrate(m, 0.6), -1.2, 8.3, 0.8, 0.7);
    at(createCrate(m), 1.3, 8.1, 0, -0.3);

    // palms in tubs, like the reference ship
    at(createPalm(m, 3.4, 1), -2.3, -12.6);
    at(createPalm(m, 3.0, 2), 2.4, -11.4);
    at(createPalm(m, 2.8, 3), -1.9, 11.0);

    // hatch grating
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 2.4),
      [m.honeyWood, m.honeyWood, m.grate, m.honeyWood, m.honeyWood, m.honeyWood]);
    at(hatch, 0, 3.3, 0.1);

    // stairs up to the quarterdeck and forecastle
    const stairs = (x, zFoot, zTop, yFoot, yTop, name) => {
      const n = 7;
      const g = new THREE.Group();
      g.name = name;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.3), m.honeyWood);
        step.position.set(x, THREE.MathUtils.lerp(yFoot, yTop, t), THREE.MathUtils.lerp(zFoot, zTop, t));
        g.add(step);
      }
      for (const sx of [-0.52, 0.52]) {
        g.add(spar(V(x + sx, yFoot, zFoot), V(x + sx, yTop, zTop), 0.05, 0.05, m.redPaint, 'stair_rail'));
      }
      props.add(g);
    };
    const qz = QUARTERDECK_START * HALF_LENGTH, fz = FORECASTLE_START * HALF_LENGTH;
    const qy = mainDeck(QUARTERDECK_START);
    for (const x of [-3.0, 3.0]) stairs(x, qz + 1.6, qz, qy, qy + 1.8, 'stairs_quarterdeck');
    stairs(0, fz - 1.3, fz, mainDeck(FORECASTLE_START), mainDeck(FORECASTLE_START) + 1.2, 'stairs_forecastle');

    // ship's bell at the forecastle rail
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.32, 12, 1, true), m.gold);
    bell.position.set(0.9, floorAt(0.64) + 1.35, fz + 0.15);
    bell.name = 'bell';
    props.add(bell);

    // catheads + anchors
    for (const sd of SIDES) {
      const cz = 10.2, cs = sOf(cz), gy = gunwale(cs), hx = hullX(cs, gy);
      const cat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 0.25), m.redPaint);
      cat.position.set(sd * (hx + 0.3), gy - 0.15, cz);
      cat.name = 'cathead';
      const anchor = createAnchor(m);
      anchor.position.set(sd * (hx + 0.7), gy - 0.4, cz);
      anchor.rotation.y = Math.PI / 2;
      props.add(cat, anchor);
    }
  }

  // ================================================================ runtime API
  /** 0 = sails furled up to the yards, 1 = fully set. */
  setSailAmount(a) {
    if (this.def?.racer) a = 1; // the skiff runs on its engines: its one sail stays set
    this.sailAmount = THREE.MathUtils.clamp(a, 0, 1);
    const k = 0.06 + 0.94 * this.sailAmount;
    for (const { rig, uniform } of this.parts.sails) {
      if (uniform) rig.children[0].scale.setScalar(Math.max(k, 0.06));
      else rig.scale.y = k;
    }
  }

  /** Take hull damage (percent of max). `point` = world position of the hit, if known. */
  /** Turn the whole ship (and its serpents) to grey stone, or back. Animations stop while stone. */
  setPetrified(on) {
    on = !!on;
    if (on === !!this.petrified) return;
    this.petrified = on;
    this.traverse((o) => {
      if (!o.isMesh || o === this.ghost || o.userData.isTag) return;
      if (on) {
        o.userData.liveMaterial = o.material;
        o.material = Array.isArray(o.material) ? o.material.map(stoneMaterial) : stoneMaterial(o.material);
      } else if (o.userData.liveMaterial) {
        o.material = o.userData.liveMaterial;
        delete o.userData.liveMaterial;
      }
    });
  }

  damage(amount, cause = 'unknown', point = null, { silent = false } = {}) {
    if (this.health <= 0 || amount <= 0) return;
    const before = this.health;
    this.health = Math.max(0, this.health - amount);
    if (silent) return; // e.g. poison ticks: no per-frame toasts
    for (const fn of this.damageListeners) fn({ amount: before - this.health, cause, point, health: this.health });
  }

  /** Register fn({amount, cause, point, health}) to run whenever the ship is damaged. */
  onDamage(fn) {
    this.damageListeners.push(fn);
  }

  repair() {
    this.health = this.maxHealth;
  }

  get wrecked() {
    return this.health <= 0;
  }

  /** Swing every yard (and its sail) round its mast. Radians, + = sails face toward port. */
  setBrace(angle) {
    for (const b of this.parts.braces) b.rotation.y = angle;
  }

  /** Rudder angle in radians (+ = turn to port). The helm wheel spins to match. */
  setRudder(angle) {
    this.parts.rudder.rotation.y = -angle;
    this.parts.wheel.rotation.z = angle * 6;
  }

  /** Point the flags along a ship-local wind direction (radians, 0 = blowing toward the bow). */
  setWind(localAngle, strength = 1) {
    this.windFill = strength;
    for (const { pivot } of this.parts.flags) pivot.rotation.y = -Math.PI / 2 + localAngle;
  }

  /**
   * Fire one side's cannons in a quick ripple. Each gun recoils; `onShot(cannon)` is called
   * at the moment it fires (spawn smoke / cannonballs there).
   */
  fireBroadside(side, onShot) {
    this.parts.cannons[side].forEach((c, i) => setTimeout(() => {
      c.userData.recoil = 1;
      onShot?.(c);
    }, i * 140 + Math.random() * 60));
  }

  /** Float on the waves and animate cloth/cannons. */
  update(dt, time, waves) {
    // --- buoyancy: sample bow, stern, port, starboard and centre
    const h = this.rotation.y;
    const fx = Math.sin(h), fz = Math.cos(h); // forward
    const px = Math.cos(h), pz = -Math.sin(h); // port
    const X = this.position.x, Z = this.position.z;
    const L = this.hull.halfLength * 0.73, B = this.hull.beam;
    const hb = waves.getHeight(X + fx * L, Z + fz * L, time);
    const hs = waves.getHeight(X - fx * L, Z - fz * L, time);
    const hp = waves.getHeight(X + px * B, Z + pz * B, time);
    const hsb = waves.getHeight(X - px * B, Z - pz * B, time);
    const hc = waves.getHeight(X, Z, time);

    const targetY = (hb + hs + hp + hsb + 2 * hc) / 6 - 0.15;
    const targetPitch = Math.atan2(hs - hb, 2 * L) * 0.85;
    const targetRoll = Math.atan2(hp - hsb, 2 * B) * 0.6 + this.heel;

    const f = this.float;
    if (!f.initialised) {
      Object.assign(f, { y: targetY, pitch: targetPitch, roll: targetRoll, initialised: true });
    }
    const k = 1 - Math.exp(-dt * 2.2);
    f.y += (targetY - f.y) * k;
    f.pitch += (targetPitch - f.pitch) * k;
    f.roll += (targetRoll - f.roll) * k;
    const sink = this.sink ?? 0; // > 0 while going down (multiplayer)
    // submerged: the waves stop rocking it; it just sits at its depth
    const depth = this.depth ?? 0;
    const air = this.air ?? 0; // airborne (storm leap): no waves either
    const calm = THREE.MathUtils.clamp(Math.max(depth / 4, air / 3), 0, 1);
    this.body.position.y = f.y * (1 - calm) - sink - depth + air;
    this.body.rotation.set((f.pitch + sink * 0.05) * (1 - calm) - (this.divePitch ?? 0), 0, (f.roll + sink * 0.035) * (1 - calm));
    if (this.ghost) {
      const o = this.showGhost ? THREE.MathUtils.clamp((depth - 1) / 4, 0, 1) * 0.32 : 0;
      this.ghostMat.opacity = o;
      this.ghost.visible = o > 0.01;
    }

    if (this.petrified) return; // stone: no wheels, serpents, cloth or recoil

    // --- paddle wheels turn with the ship's speed (bottom of the wheel pushes aft)
    if (this.parts.paddleWheels?.length && dt > 0) {
      const v = this._lastPos ? this.position.distanceTo(this._lastPos) / dt : 0;
      this._lastPos = this.position.clone();
      this.wheelSpeed = (this.wheelSpeed ?? 0) + (Math.min(v, 25) - (this.wheelSpeed ?? 0)) * Math.min(1, dt * 3);
      for (const w of this.parts.paddleWheels) w.rotation.z -= (this.wheelSpeed / this.wheelRadius) * dt;
    }
    this.serpents?.update(dt, time, waves);

    // --- cloth
    const fill = this.windFill * (0.35 + 0.65 * this.sailAmount);
    for (const { mesh } of this.parts.sails) applySailShape(mesh, time, fill);
    for (const { mesh } of this.parts.flags) animateFlag(mesh, time, this.windFill);

    // --- bow cannon kick (Crimson Sovereign)
    const bc = this.parts.bowCannon;
    if (bc && bc.kick > 0) {
      bc.kick = Math.max(0, bc.kick - dt * 1.4);
      const k = bc.kick > 0.85 ? (1 - bc.kick) / 0.15 : bc.kick / 0.85; // snap back, ease forward
      bc.group.position.copy(bc.base).addScaledVector(bc.axis, -1.4 * k);
    }

    // --- ship-specific animation (the skiff's fans, exhaust flames and captain)
    this.parts.animate?.(dt, time, waves);

    // --- bow battery kick (Iron Admiral): each chaser slides back along the ship and eases forward
    for (const g of this.parts.bowBattery ?? []) {
      if (g.kick <= 0) continue;
      g.kick = Math.max(0, g.kick - dt * 1.6);
      const k = g.kick > 0.85 ? (1 - g.kick) / 0.15 : g.kick / 0.85;
      g.group.position.copy(g.base).z -= 0.9 * k;
    }

    // --- cannon recoil
    for (const side of ['port', 'starboard']) {
      for (const c of this.parts.cannons[side]) {
        const r = c.userData.recoil;
        if (r <= 0) continue;
        c.userData.recoil = Math.max(0, r - dt * 1.2);
        const t = 1 - c.userData.recoil;
        c.userData.carriage.position.x = -0.9 * Math.sin(Math.min(t * 6, Math.PI / 2)) * (1 - t);
      }
    }
  }
}
