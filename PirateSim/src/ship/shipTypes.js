import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HALF_LENGTH, MAX_HALF_BEAM, hullX, floorAt, gunwale } from './shape.js';

/**
 * Ships players can choose. 'procedural' = built in code (PirateShip), 'model' = a GLB from Art/models.
 * For a model: which top-level object in the file, which way its bow points, how long it should be,
 * and where its waterline is (fraction of the model's height, keel = 0).
 */
export const SHIP_TYPES = [
  {
    id: 'tempest', name: 'Red Tempest', kind: 'procedural', dreadAura: true,
    blurb: "Three-master with the dragon figurehead. 12 cannons. Dread Aura (V): stuns every ship nearby.",
  },
  {
    id: 'dawn', name: 'Golden Dawn', kind: 'procedural', builder: 'dawn', stormLeap: true, sunfireCannon: true,
    blurb: 'Lion-sun figurehead, lawn deck, sun-crest sail. 8 cannons. Storm Leap (hold G), Sunfire Cannon beam (V).',
  },
  {
    id: 'sovereign', name: 'Crimson Sovereign', kind: 'procedural', builder: 'sovereign', bowCannon: true,
    blurb: 'Gold-caged bow with a giant cannon and mermaid, crimson sails, gilded stern. 12 cannons. Bow cannon (V): huge exploding ball.',
  },
  {
    id: 'warden', name: 'Iron Admiral', kind: 'procedural', builder: 'warden', bowBattery: true,
    blurb: 'Navy three-master: blue hull, white scroll figurehead, anchor sails. 12 cannons. Bow Battery (V): three bow chasers fire a volley (12% a shell).',
  },
  {
    id: 'skiff', name: 'Ember Skiff', kind: 'procedural', builder: 'skiff', racer: true, flameBoost: true,
    // one-man race boat: engines + one sail, light and quick to turn (overrides ShipController.params)
    handling: { maxSpeed: 14.9, turnRate: 52, turnResponse: 4.8, turnDrag: 0.11, accel: 1.2, decel: 0.7, rudderSpeed: 180 },
    blurb: 'One-man race boat: yellow-and-red banana hull, twin fire engines, one sail. No cannons. Flame Boost (V): a burst of speed.',
  },
  {
    id: 'frost', name: 'Frost Cycle', kind: 'procedural', builder: 'frost', racer: true, frostSprint: true, boostName: 'Frost Sprint',
    // a bicycle on its own ice road: nimbler than the skiff, a touch less top speed
    handling: { maxSpeed: 14.6, turnRate: 58, turnResponse: 5.3, turnDrag: 0.1, accel: 1.3, decel: 0.8, rudderSpeed: 200 },
    blurb: 'A vintage bicycle that freezes the sea into an ice road under its wheels. Nimble in the turns. Frost Sprint (V): pedal flat out in a burst of ice.',
  },
  {
    id: 'trike', name: 'Smoke Trike', kind: 'procedural', builder: 'trike', racer: true, boostName: 'Smoke Screen',
    // a heavy amphibious three-wheeler: the best top speed, slow to get going, wide in the turns
    handling: { maxSpeed: 15.2, turnRate: 48, turnResponse: 4.4, turnDrag: 0.12, accel: 1.1, decel: 0.6, rudderSpeed: 170 },
    blurb: 'Amphibious military trike on big knobby tyres, two smoke stacks billowing. Fastest flat out, heavy in the turns. Smoke Screen (V): a burst of speed and a wall of smoke behind.',
  },
  {
    id: 'dinghy', name: 'Driftwood Dinghy', kind: 'procedural', builder: 'dinghy', racer: true, boostName: 'Oar Rush',
    // a little rowing boat: quick off the line and the tightest turner, the lowest top speed
    handling: { maxSpeed: 14.3, turnRate: 62, turnResponse: 5.8, turnDrag: 0.09, accel: 1.4, decel: 0.9, rudderSpeed: 210 },
    blurb: 'A weathered oak rowing boat with scroll-carved posts, a barrel and a sack aboard. Quickest off the line, turns on a coin. Oar Rush (V): a mighty double stroke and a burst of speed.',
  },
  {
    id: 'raft', name: 'Coffin Boat', kind: 'procedural', builder: 'raft', racer: true, boostName: 'Ghost Wind',
    // a narrow throne-boat under one black sail: well balanced, quick and steady
    handling: { maxSpeed: 14.7, turnRate: 55, turnResponse: 5, turnDrag: 0.1, accel: 1.25, decel: 0.8, rudderSpeed: 190 },
    blurb: 'A coffin-shaped boat with a velvet throne, a black sail on a cross-yard mast and green-flamed candles. Well balanced. Ghost Wind (V): the candles roar and the sail fills.',
  },
  {
    id: 'melody', name: "Queen's Melody", kind: 'procedural', builder: 'melody', soulSiphon: true, shipSong: true,
    blurb: 'A cake of a galleon: frosting drips, queen figurehead, birthday cake. 10 cannons. Soul Siphon (V): steal 15% life.',
  },
  {
    id: 'requiem', name: 'Black Requiem', kind: 'procedural', builder: 'requiem', blackHole: true,
    blurb: "A dread pirate's ship: horned skull figurehead, giant log outriggers, black sails. 10 cannons. Black Hole (V): drags every ship nearby toward you, 15%.",
  },
  {
    id: 'abyss', name: 'Abyss Diver', kind: 'model', file: 'models/abyss_diver.glb', node: null,
    bow: '+z', length: 30, waterline: 0.32, submarine: true, flag: 'textures/abyss/flag.webp', tideGrip: true,
    blurb: 'Submarine: dives and surfaces (Z / X), runs on engines, fires torpedoes. Tide Grip (V): lifts every ship nearby into the air and drops it (15%).',
  },
  {
    id: 'viper', name: "Serpent's Kiss", kind: 'procedural', builder: 'viper', serpents: true, snakeFire: true, heartBeam: true,
    blurb: 'Palace galleon pulled by two sea serpents, side paddle wheels. 8 cannons. Snake Fire breath (G), Love Beam hearts that petrify (V).',
  },
  // A GLB ship would look like this (the old AI-generated model, file renamed to Dawn.glb):
  // { id: 'dawn_glb', name: 'Dawn (3D model)', kind: 'model', file: 'models/Dawn.glb', node: 0,
  //   bow: '+x', length: 26, waterline: 0.085, cannonsPerSide: 4, blurb: '...' },
];
/** The ship every bot sails when it's added (the navy's Iron Admiral); still playable too. */
export const BOT_SHIP = 'warden';
/** Race mode is for one-man ships (`racer: true`); battles are for the rest. */
export const RACE_SHIPS = SHIP_TYPES.filter((t) => t.racer);
export const BATTLE_SHIPS = SHIP_TYPES.filter((t) => !t.racer);
export const RACE_BOT_SHIP = 'skiff';
/** Race bots take turns on the one-man ships (n = how many bots there are already). */
export const raceBotShip = (n) => RACE_SHIPS[n % RACE_SHIPS.length]?.id ?? RACE_BOT_SHIP;
export const shipType = (id) => SHIP_TYPES.find((t) => t.id === id) ?? SHIP_TYPES[0];

/** Hull description every ship provides (ship-local metres, +Z bow, waterline y = 0). */
export const RED_FORCE_HULL = {
  halfLength: HALF_LENGTH,
  beam: MAX_HALF_BEAM * 0.8,
  height: 30,
  halfWidth: (s, y) => hullX(s, y),
  floor: floorAt,
  gunwale,
};

const BOW_ROT = { '+x': -Math.PI / 2, '-x': Math.PI / 2, '+z': 0, '-z': Math.PI };

/**
 * Cut parts out of a single-mesh model so they can move: every triangle of `mesh` inside a
 * wheel spec (on that side, beyond minAbsZ, within radius of the centre) goes into its own
 * mesh under a pivot at the wheel centre. Returns the pivots (spin them around local Z).
 */
function splitPaddleWheels(mesh, wheels) {
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const attrs = Object.keys(g.attributes);
  const keep = Object.fromEntries(attrs.map((a) => [a, []]));
  const parts = wheels.map(() => Object.fromEntries(attrs.map((a) => [a, []])));
  const p = g.attributes.position;
  const inWheel = (i, w) => {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    return Math.sign(z) === Math.sign(w.center[2]) && Math.abs(z) > w.minAbsZ
      && Math.hypot(x - w.center[0], y - w.center[1]) < w.radius;
  };
  for (let t = 0; t < p.count / 3; t++) {
    const wi = wheels.findIndex((w) => inWheel(t * 3, w) && inWheel(t * 3 + 1, w) && inWheel(t * 3 + 2, w));
    const dst = wi < 0 ? keep : parts[wi];
    for (const a of attrs) {
      const attr = g.attributes[a];
      for (let k = 0; k < 3; k++) for (let c = 0; c < attr.itemSize; c++) dst[a].push(attr.array[(t * 3 + k) * attr.itemSize + c]);
    }
  }
  const build = (data, offset) => {
    const out = new THREE.BufferGeometry();
    for (const a of attrs) out.setAttribute(a, new THREE.Float32BufferAttribute(data[a], g.attributes[a].itemSize));
    if (offset) out.translate(-offset[0], -offset[1], -offset[2]);
    return out;
  };
  mesh.geometry = build(keep);
  return wheels.map((w, i) => {
    const pivot = new THREE.Group();
    pivot.name = `paddle_wheel_${i}`;
    pivot.position.set(...w.center);
    pivot.userData.radius = w.radius;
    const wheel = new THREE.Mesh(build(parts[i], w.center), mesh.material);
    pivot.add(wheel);
    mesh.add(pivot);
    return pivot;
  });
}
const STATIONS = 24;

/** Measure a model's hull by raycasting it: deck height and hull half-width along its length. */
function measureHull(object, halfLength) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const rc = new THREE.Raycaster();
  const floors = [], widths = [];
  for (let i = 0; i <= STATIONS; i++) {
    const s = -0.95 + (1.9 * i) / STATIONS;
    const z = s * halfLength;
    // deck: shoot down beside the centreline; the lowest hit is the deck (cabins/sails are above it)
    let floor = null;
    for (const x of [-1.6, 1.6]) {
      rc.set(new THREE.Vector3(x, box.max.y + 5, z), new THREE.Vector3(0, -1, 0));
      const hits = rc.intersectObject(object, true).filter((h) => h.point.y > -1);
      if (hits.length) floor = Math.max(floor ?? -Infinity, hits[hits.length - 1].point.y);
    }
    // hull side: shoot inward from both sides at a few heights, keep the widest
    let w = 0;
    for (const y of [0.3, 1.2, 2.2]) {
      for (const side of [1, -1]) {
        rc.set(new THREE.Vector3(side * (box.max.x + 5), y, z), new THREE.Vector3(-side, 0, 0));
        const h = rc.intersectObject(object, true)[0];
        if (h) w = Math.max(w, Math.abs(h.point.x));
      }
    }
    floors.push(floor);
    widths.push(w);
  }
  // fill gaps at the very ends from neighbours
  const fill = (a) => a.map((v, i) => v ?? a.slice(i).find((x) => x != null) ?? a.slice(0, i).reverse().find((x) => x != null) ?? 2);
  const F = fill(floors), W = fill(widths.map((w) => w || null)).map((w) => w ?? 0.5);
  const sample = (arr, s) => {
    const t = THREE.MathUtils.clamp((s + 0.95) / 1.9, 0, 1) * STATIONS;
    const i = Math.min(STATIONS - 1, Math.floor(t));
    return THREE.MathUtils.lerp(arr[i], arr[i + 1], t - i);
  };
  const beam = Math.max(...W);
  return {
    halfLength,
    beam: beam * 0.8,
    height: box.max.y,
    halfWidth: (s) => (Math.abs(s) > 1 ? 0 : sample(W, s)),
    floor: (s) => sample(F, s),
    gunwale: (s) => sample(F, s) + 1.4,
    box,
  };
}

/** Highest points of the model (one per mast), used as lightning targets. */
function findMastheads(object) {
  object.updateMatrixWorld(true);
  const pts = [];
  const v = new THREE.Vector3();
  object.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 3) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone());
  });
  const top = Math.max(...pts.map((p) => p.y));
  const high = pts.filter((p) => p.y > top * 0.82);
  // cluster along the length in 4 m bins, take the tallest point of each
  const bins = new Map();
  for (const p of high) {
    const k = Math.round(p.z / 4);
    if (!bins.has(k) || bins.get(k).y < p.y) bins.set(k, p);
  }
  return [...bins.values()];
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // models are meshopt-compressed (gltf-transform)
const fbxLoader = new FBXLoader();
const files = new Map();

/** Load every model ship once (call at startup; resolves when all are ready). */
export async function loadShipModels() {
  const base = import.meta.env.BASE_URL;
  await Promise.all(SHIP_TYPES.filter((t) => t.kind === 'model').map(async (t) => {
    if (!files.has(t.file)) {
      const fbx = t.file.toLowerCase().endsWith('.fbx');
      files.set(t.file, fbx ? fbxLoader.loadAsync(base + t.file).then((o) => ({ scene: o })) : loader.loadAsync(base + t.file));
    }
    const gltf = await files.get(t.file);
    const src = t.node == null ? gltf.scene : gltf.scene.children[t.node];
    // normalise: bow along +Z, scaled to length, keel at -waterline so the waterline is y = 0
    const holder = new THREE.Group();
    const inner = src.clone(true);
    inner.position.set(0, 0, 0);
    inner.rotation.set(0, 0, 0);
    if (t.paddleWheels) { // cut the wheels out of the (single) mesh so they can spin
      let mesh = null;
      inner.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
      splitPaddleWheels(mesh, t.paddleWheels);
    }
    holder.add(inner);
    const raw = new THREE.Box3().setFromObject(holder);
    const size = raw.getSize(new THREE.Vector3());
    const scale = t.length / Math.max(size.x, size.z);
    inner.scale.setScalar(scale);
    holder.rotation.y = BOW_ROT[t.bow] ?? 0;
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    holder.position.set(-(box.min.x + box.max.x) / 2, -box.min.y - t.waterline * (box.max.y - box.min.y), -(box.min.z + box.max.z) / 2);
    const template = new THREE.Group();
    template.add(holder);
    template.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = o.receiveShadow = true;
        o.userData.sharedGeometry = true;
        // these generated materials are fully metallic, which reads too dark without an env map
        for (const mat of [o.material].flat()) {
          if (mat.metalness !== undefined) mat.metalness = Math.min(mat.metalness, 0.15);
          if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
        }
      }
    });
    t.asset = {
      modelScale: scale,
      template,
      hull: measureHull(template, t.length / 2),
      mastheads: findMastheads(template),
    };
  }));
}
