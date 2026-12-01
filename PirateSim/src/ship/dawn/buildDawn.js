import * as THREE from 'three';
import {
  HL, AFT_START, AFT_RAISE, FORE_START, FORE_RAISE, mainDeck, gunwale, floorAt, halfWidth, keelDepth, DAWN_HULL,
} from './dawnShape.js';
import { createDawnMaterials } from './dawnMaterials.js';
import {
  RopeBuilder, squareSail, createFlag, createCannon, createWheel, createLantern, createBarrel, spar,
} from '../parts.js';
import { mergeStatic } from '../mergeStatic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SIDES = [1, -1]; // +1 port (+X), -1 starboard

function geo(pos, uv, idx, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Point on the hull skin at (s, y), `out` metres outward, + yaw that faces outward. */
function onHull(s, y, side, out = 0.05) {
  const hx = halfWidth(s, y);
  const slope = (halfWidth(s + 0.01, y) - halfWidth(s - 0.01, y)) / (0.02 * HL);
  return { pos: V(side * (hx + out), y, s * HL), yaw: side > 0 ? Math.atan(slope) : Math.PI - Math.atan(slope) };
}

// ------------------------------------------------------------------ hull shell
function hullGeometry(stations = 120, ringN = 26) {
  const pos = [], uv = [], col = [], idx = [];
  const dark = [0.5, 0.38, 0.3], wood = [1, 1, 1];
  const ring = (s) => {
    const d = keelDepth(s), g = gunwale(s);
    return Array.from({ length: ringN + 1 }, (_, k) => {
      const t = k / ringN;
      const y = -d + (g + d) * (t < 0.5 ? t * t * 2 : t); // more rings low down for the round bilge
      return { y, c: y < 0.25 ? dark : wood };
    });
  };
  for (const side of SIDES) {
    const start = pos.length / 3;
    for (let i = 0; i <= stations; i++) {
      const s = -1 + (2 * i) / stations;
      for (const { y, c } of ring(s)) {
        pos.push(side * halfWidth(s, y), y, s * HL);
        uv.push((s * HL) / 6, y / 2);
        col.push(...c);
      }
    }
    for (let i = 0; i < stations; i++) {
      for (let j = 0; j < ringN; j++) {
        const a = start + i * (ringN + 1) + j, b = a + ringN + 1;
        if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
        else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  // flat transom at the stern
  const start = pos.length / 3;
  const r = ring(-1);
  for (const { y, c } of r) {
    for (const side of SIDES) {
      const x = side * halfWidth(-1, y);
      pos.push(x, y, -HL);
      uv.push(x / 6, y / 2);
      col.push(...c);
    }
  }
  for (let j = 0; j < r.length - 1; j++) {
    const a = start + j * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  return geo(pos, uv, idx, col);
}

/** Painted band hugging the hull between y0(s)..y1(s); `tile` = metres per texture repeat. */
function band(y0, y1, tile, sFrom = -1, sTo = 0.97, transom = true) {
  const pos = [], uv = [], idx = [];
  const rows = 3, stations = 110, OUT = 0.03;
  for (const side of SIDES) {
    const start = pos.length / 3;
    for (let i = 0; i <= stations; i++) {
      const s = sFrom + ((sTo - sFrom) * i) / stations;
      const a = y0(s), b = y1(s);
      for (let r = 0; r <= rows; r++) {
        const y = a + ((b - a) * r) / rows;
        pos.push(side * (halfWidth(s, y) + OUT), y, s * HL);
        uv.push(((side > 0 ? -1 : 1) * s * HL) / tile, r / rows);
      }
    }
    for (let i = 0; i < stations; i++) {
      for (let r = 0; r < rows; r++) {
        const a = start + i * (rows + 1) + r, b = a + rows + 1;
        if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
        else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  if (transom && sFrom <= -1) {
    const start = pos.length / 3;
    const a = y0(-1), b = y1(-1);
    for (let r = 0; r <= rows; r++) {
      const y = a + ((b - a) * r) / rows;
      const w = halfWidth(-1, y) + OUT;
      pos.push(w, y, -HL - OUT, -w, y, -HL - OUT);
      uv.push(0, r / rows, (2 * w) / tile, r / rows);
    }
    for (let r = 0; r < rows; r++) {
      const a2 = start + r * 2;
      idx.push(a2, a2 + 2, a2 + 1, a2 + 1, a2 + 2, a2 + 3);
    }
  }
  return geo(pos, uv, idx);
}

function deckStrip(s0, s1, yOf, steps, tile = 4, inset = 0.14) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= steps; i++) {
    const s = s0 + ((s1 - s0) * i) / steps;
    const y = yOf(s), z = s * HL;
    const hw = Math.max(halfWidth(s, y) - inset, 0.01);
    pos.push(-hw, y, z, hw, y, z);
    uv.push(z / tile, -hw / tile, z / tile, hw / tile);
    if (i < steps) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  return geo(pos, uv, idx);
}

/** Wall across the ship at station s from y0 to y1, textured 0..1 across its face. */
function bulkhead(s, y0, y1, flip = false) {
  const z = s * HL;
  const w0 = halfWidth(s, y0) - 0.12, w1 = halfWidth(s, y1) - 0.12;
  const W = Math.max(w0, w1);
  const u = (x) => (flip ? 1 - (x + W) / (2 * W) : (x + W) / (2 * W));
  return geo([-w0, y0, z, w0, y0, z, -w1, y1, z, w1, y1, z],
    [u(-w0), 0, u(w0), 0, u(-w1), 1, u(w1), 1], [0, 1, 2, 2, 1, 3]);
}

/** Textured quad from 4 corners (a,b bottom; c,d top). */
function quad(a, b, c, d) {
  return geo([...a.toArray(), ...b.toArray(), ...c.toArray(), ...d.toArray()], [0, 0, 1, 0, 0, 1, 1, 1], [0, 1, 2, 2, 1, 3]);
}

// ------------------------------------------------------------------ the ship
/**
 * Build the Golden Dawn into `ship` (a PirateShip): fills ship.body, ship.parts and ship.hull.
 * Follows the references: round wooden hull with a sweeping black band into the big "1" ring,
 * red bulwarks with white trim and portholes rising into tall red shields at the bow, the
 * lion-sun figurehead (with the Sunfire Cannon hidden in its mouth) and the helm behind it, a lawn
 * deck with a swing tree, the sun-crest sail and domed crow's nest on the foremast, the striped
 * sail aft, a two-storey aft castle topped by the domed library tower, and the Storm Leap
 * port out of the stern.
 */
export function buildDawn(ship) {
  const m = createDawnMaterials(ship.renderer);
  const sm = ship.mats; // shared ship materials (rope, iron, cannons, lanterns...)
  const body = ship.body;
  const parts = ship.parts;
  ship.hull = DAWN_HULL;
  const ropes = new RopeBuilder();
  const add = (obj, name) => { if (name) obj.name = name; body.add(obj); return obj; };
  const mesh = (g, mat, name) => add(new THREE.Mesh(g, mat), name);
  const md = mainDeck;

  // ---- hull: wooden planks, black band sweeping down into the "1" ring, red porthole bulwarks
  mesh(hullGeometry(), m.hull, 'hull');
  const dip = (s) => 0.95 * Math.exp(-(((s + 0.05) / 0.24) ** 2));
  mesh(band((s) => md(s) - 2.3 - dip(s), (s) => md(s) - 1.95 - dip(s), 6, -1, 0.95), m.blackBand, 'band_black');
  mesh(band((s) => md(s) - 1.12, (s) => md(s) - 0.96, 3, -1, 0.95), m.white, 'band_white_lower');
  mesh(band((s) => md(s) - 0.96, (s) => gunwale(s) - 0.24, 2.6, -1, 0.95), m.bandPorts, 'band_portholes');
  mesh(band((s) => gunwale(s) - 0.24, (s) => gunwale(s) - 0.02, 3), m.white, 'band_rail_white');

  // the big "1" ring low amidships, both sides
  for (const sd of SIDES) {
    const p = onHull(-0.05, md(-0.05) - 2.5, sd, 0.12);
    const e = mesh(new THREE.PlaneGeometry(3.4, 3.4), m.emblem, 'emblem_one');
    e.position.copy(p.pos);
    e.rotation.y = p.yaw + Math.PI / 2;
  }
  // white scroll curls where the red bulwarks end, fore and aft
  for (const sd of SIDES) {
    for (const [s, rz] of [[0.42, 0.4], [-0.42, Math.PI - 0.4]]) {
      const p = onHull(s, gunwale(s) - 0.1, sd, 0.16);
      const curl = mesh(new THREE.TorusGeometry(0.55, 0.14, 8, 24, Math.PI * 1.5), m.white, 'scroll_curl');
      curl.position.copy(p.pos);
      curl.rotation.set(0, p.yaw + Math.PI / 2, rz);
    }
  }
  // tall red shields rising either side of the lion (the bow ornament)
  for (const sd of SIDES) {
    const s = 0.84, y0 = md(s) - 0.4, h = 4.6;
    const p = onHull(s, y0 + 1.2, sd, 0.18);
    const panel = mesh(new THREE.PlaneGeometry(2.4, h), m.bowPanel, 'bow_shield');
    panel.position.set(p.pos.x, y0 + h / 2, p.pos.z);
    panel.rotation.y = p.yaw + Math.PI / 2;
  }

  // ---- decks: lawn amidships, planks fore and aft
  mesh(deckStrip(AFT_START - 0.01, FORE_START + 0.01, md, 60, 4), m.grass, 'lawn_deck');
  mesh(deckStrip(-1, AFT_START, (s) => md(s) + AFT_RAISE, 24, 3), m.planks, 'aft_deck');
  mesh(deckStrip(FORE_START, 0.97, (s) => md(s) + FORE_RAISE, 20, 3, 0.12), m.planks, 'fore_deck');
  mesh(bulkhead(AFT_START, md(AFT_START), md(AFT_START) + AFT_RAISE), m.woodWall, 'aft_wall');
  mesh(bulkhead(FORE_START, md(FORE_START), md(FORE_START) + FORE_RAISE, true), m.woodWall, 'fore_wall');

  // ---- aft castle: two storeys of red rooms with white balconies, the round library on top
  const aftFloor = floorAt(-0.75);
  const CZ0 = -11.0, CZ1 = -6.4, CW = 3.7, CH = 2.8;
  const cz = (CZ0 + CZ1) / 2, cl = CZ1 - CZ0;
  const castle = add(new THREE.Group(), 'aft_castle');
  for (const sd of SIDES) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(cl, CH), m.cabinUpper);
    wall.position.set(sd * CW, aftFloor + CH / 2, cz);
    wall.rotation.y = sd * Math.PI / 2;
    castle.add(wall);
  }
  const front = new THREE.Mesh(new THREE.PlaneGeometry(CW * 2, CH), m.cabinRight);
  front.position.set(0, aftFloor + CH / 2, CZ1);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(CW * 2, CH), m.cabinRight);
  backWall.position.set(0, aftFloor + CH / 2, CZ0);
  backWall.rotation.y = Math.PI;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(CW * 2 + 0.5, 0.2, cl + 0.5), m.white);
  roof.position.set(0, aftFloor + CH + 0.1, cz);
  castle.add(front, backWall, roof);
  // white balustrade round the roof
  const rail = (w, x, z, ry) => {
    const g = new THREE.PlaneGeometry(w, 0.75);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (w / 2.4));
    const r = new THREE.Mesh(g, m.railing);
    r.position.set(x, aftFloor + CH + 0.55, z);
    r.rotation.y = ry;
    castle.add(r);
  };
  for (const sd of SIDES) rail(cl + 0.4, sd * (CW + 0.2), cz, Math.PI / 2);
  rail(CW * 2 + 0.4, 0, CZ1 + 0.2, 0);
  // the library / surveying room: a round room with windows under a red-and-yellow dome
  const tower = new THREE.Group();
  tower.name = 'library_tower';
  tower.position.set(0, aftFloor + CH + 0.2, CZ0 + 1.9);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 1.5, 28, 1, true), m.drum);
  drum.position.y = 0.75;
  const ledge = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.18, 28), m.white);
  ledge.position.y = 1.55;
  const tdome = new THREE.Mesh(new THREE.SphereGeometry(2.15, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), m.dome);
  tdome.position.y = 1.6;
  tdome.scale.y = 0.85;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.6, 10), m.white);
  lantern.position.y = 3.6;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 10), m.black);
  cap.position.y = 4.2;
  tower.add(drum, ledge, tdome, lantern, cap);
  add(tower);

  // Storm Leap port: the big barrel out of the stern
  const port = new THREE.Group();
  port.name = 'burst_port';
  port.position.set(0, md(-1) - 0.2, -HL - 0.9);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.2, 24), m.planks);
  barrel.rotation.x = Math.PI / 2;
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24), m.black);
  mouth.position.z = -1.12;
  mouth.rotation.y = Math.PI;
  port.add(barrel, mouth);
  for (const z of [-0.95, 0.6]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.17, 0.08, 6, 28), m.iron);
    hoop.position.z = z;
    port.add(hoop);
  }
  add(port);

  // ---- lion-sun figurehead (3D): round yellow face, white muzzle with a hinged jaw, petal mane,
  //      crossbones and a gold ring behind. The Sunfire Cannon hides in its mouth.
  const lion = new THREE.Group();
  lion.name = 'figurehead';
  const LY = md(1) + FORE_RAISE + 2.4, LZ = HL + 0.5;
  lion.position.set(0, LY, LZ);
  const lm = {
    face: new THREE.MeshStandardMaterial({ color: 0xf7d23e, emissive: 0xf7c030, emissiveIntensity: 0.22, roughness: 0.45 }),
    muzzle: new THREE.MeshStandardMaterial({ color: 0xfbf6ea, emissive: 0xfff4e0, emissiveIntensity: 0.25, roughness: 0.5 }),
    nose: new THREE.MeshStandardMaterial({ color: 0x5a3420, roughness: 0.35 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x111014, roughness: 0.15, metalness: 0.1 }),
    shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    mouth: new THREE.MeshStandardMaterial({ color: 0x3a0c0c, roughness: 0.8 }),
    tongue: new THREE.MeshStandardMaterial({ color: 0xd8484a, roughness: 0.5 }),
    petalA: new THREE.MeshStandardMaterial({ color: 0xf0761c, emissive: 0xf06010, emissiveIntensity: 0.2, roughness: 0.55, side: THREE.DoubleSide }),
    petalB: new THREE.MeshStandardMaterial({ color: 0xe0541a, emissive: 0xe04810, emissiveIntensity: 0.2, roughness: 0.55, side: THREE.DoubleSide }),
    petalC: new THREE.MeshStandardMaterial({ color: 0xf6a42c, emissive: 0xf09020, emissiveIntensity: 0.2, roughness: 0.55, side: THREE.DoubleSide }),
    bone: new THREE.MeshStandardMaterial({ color: 0xf6f1e4, emissive: 0xfff6e8, emissiveIntensity: 0.2, roughness: 0.5 }),
  };
  const blob = (mat, [sx, sy, sz], [x, y, z], parent = lion, r = 1) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 18), mat);
    b.scale.set(sx, sy, sz);
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  blob(lm.face, [2.2, 2.08, 1.58], [0, 0, 0.3]);                    // round face
  blob(lm.muzzle, [1.08, 0.64, 0.66], [0, -0.42, 1.52]);            // upper muzzle
  blob(lm.nose, [0.42, 0.26, 0.24], [0, -0.1, 2.1]);                // nose
  blob(lm.mouth, [0.78, 0.42, 0.5], [0, -0.98, 1.25]);              // mouth cavity (seen when open)
  for (const s of [1, -1]) {
    blob(lm.eye, [0.31, 0.36, 0.17], [s * 0.8, 0.5, 1.66]);         // glossy black eyes
    blob(lm.shine, [0.09, 0.09, 0.05], [s * 0.72, 0.63, 1.82]);
  }
  // lower jaw on a hinge: drops open for the Sunfire Cannon
  const jaw = new THREE.Group();
  jaw.name = 'lion_jaw';
  jaw.position.set(0, -0.85, 0.9);
  blob(lm.muzzle, [0.9, 0.42, 0.64], [0, -0.22, 0.62], jaw);        // chin
  blob(lm.tongue, [0.55, 0.1, 0.45], [0, 0.06, 0.6], jaw);          // tongue (top of the jaw)
  lion.add(jaw);
  // petal mane: two rings of pointed orange petals radiating round the face
  const petalGeo = new THREE.LatheGeometry([[0, 0], [0.42, 0.35], [0.5, 0.95], [0.34, 1.65], [0, 2.3]]
    .map(([x, y]) => new THREE.Vector2(x, y)), 12);
  petalGeo.scale(1, 1, 0.28);
  for (const [n, r, z, sc, mats, off] of [[14, 1.75, -0.15, 1.15, [lm.petalA, lm.petalB], 0], [14, 1.6, -0.45, 1.0, [lm.petalC, lm.petalA], 0.5]]) {
    for (let k = 0; k < n; k++) {
      const a = ((k + off) / n) * Math.PI * 2;
      const p = new THREE.Mesh(petalGeo, mats[k % 2]);
      p.position.set(Math.cos(a) * r, Math.sin(a) * r, z);
      p.rotation.z = a - Math.PI / 2; // local +y points outward
      p.scale.setScalar(sc);
      lion.add(p);
    }
  }
  // crossbones behind the mane
  for (const s of [1, -1]) {
    const bone = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 8.6, 12), lm.bone);
    bone.add(shaft);
    for (const e of [1, -1]) for (const o of [1, -1]) blob(lm.bone, [1, 1, 1], [o * 0.32, e * 4.3, 0], bone, 0.46);
    bone.rotation.z = s * Math.PI / 4;
    bone.position.z = -0.85;
    lion.add(bone);
  }
  // gold studded ring, and the wooden mane disc on the back
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.2, 8, 40), m.gold);
  ring.position.z = -0.3;
  lion.add(ring);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const stud = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), m.gold);
    stud.position.set(Math.cos(a) * 2.45, Math.sin(a) * 2.45, -0.1);
    lion.add(stud);
  }
  const backDisc = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.2), m.lionBack);
  backDisc.position.z = -1.05;
  backDisc.rotation.y = Math.PI;
  lion.add(backDisc);
  add(lion);
  // Sunfire Cannon: inside the head; the jaw drops and it slides out of the mouth (SunfireCannon.js)
  const sunfire = new THREE.Group();
  sunfire.name = 'sunfire_cannon';
  sunfire.position.set(0, LY - 0.98, LZ);
  const gBarrel = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 2.6, 18), m.iron);
  tube.rotation.x = Math.PI / 2;
  const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.1, 8, 20), m.gold);
  muzzleRing.position.z = 1.3;
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.3, 18), m.black);
  bore.position.z = 1.31;
  gBarrel.add(tube, muzzleRing, bore);
  gBarrel.position.z = -0.8; // retracted: inside the head
  const muzzle = new THREE.Object3D();
  muzzle.name = 'sunfire_muzzle';
  muzzle.position.z = 1.45;
  gBarrel.add(muzzle);
  sunfire.add(gBarrel);
  add(sunfire);
  parts.sunfire = { barrel: gBarrel, muzzle, retracted: -0.8, extended: 1.9, jaw, jawOpen: 0.8 };

  // ---- masts: foremast (sun-crest sail, domed crow's nest), mainmast aft (striped sail)
  const masts = add(new THREE.Group(), 'masts');
  const FORE = { z: 3.4, top: 21.6, yard: 18.6, w: 17 };
  const MAIN = { z: -4.6, top: 18.2 };
  masts.add(spar(V(0, md(FORE.z / HL) - 0.2, FORE.z), V(0, FORE.top, FORE.z), 0.5, 0.36, m.mast, 'foremast'));
  masts.add(spar(V(0, md(MAIN.z / HL) - 0.2, MAIN.z), V(0, MAIN.top, MAIN.z), 0.4, 0.24, m.mast, 'mainmast'));
  for (const [z, y] of [[FORE.z, 9], [FORE.z, 14], [MAIN.z, 8], [MAIN.z, 12.5]]) { // iron mast bands
    const b = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.07, 6, 16), m.black);
    b.rotation.x = Math.PI / 2;
    b.position.set(0, y, z);
    masts.add(b);
  }
  // crow's nest: white room with windows under the red/yellow dome
  const nest = new THREE.Group();
  nest.name = 'crows_nest';
  nest.position.set(0, FORE.top, FORE.z);
  const nFloor = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.5, 0.35, 24), m.white);
  const room = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 1.4, 24, 1, true), m.drum);
  room.position.y = 0.88;
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.16, 24), m.white);
  lip.position.y = 1.62;
  const ndome = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m.dome);
  ndome.position.y = 1.66;
  ndome.scale.y = 0.75;
  nest.add(nFloor, room, lip, ndome);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    nest.add(spar(V(Math.cos(a) * 0.3, -2.2, Math.sin(a) * 0.3), V(Math.cos(a) * 1.4, -0.15, Math.sin(a) * 1.4), 0.08, 0.06, m.white, 'nest_strut'));
  }
  masts.add(nest);
  masts.add(spar(V(0, FORE.top + 2.8, FORE.z), V(0, FORE.top + 5.2, FORE.z), 0.07, 0.05, m.mastLight, 'flagpole_fore'));
  masts.add(spar(V(0, MAIN.top - 0.2, MAIN.z), V(0, MAIN.top + 2.2, MAIN.z), 0.07, 0.05, m.mastLight, 'flagpole_main'));

  // ---- flags
  const flags = add(new THREE.Group(), 'flags');
  const addFlag = (pos, w, h, name) => {
    const pivot = new THREE.Group();
    pivot.name = `${name}_pivot`;
    pivot.position.copy(pos);
    pivot.rotation.y = -Math.PI / 2;
    const flag = createFlag(w, h, m.flag, name);
    pivot.add(flag);
    flags.add(pivot);
    parts.flags.push({ pivot, mesh: flag });
  };
  addFlag(V(0, FORE.top + 5.1, FORE.z + 0.05), 3.2, 2.6, 'jolly_roger_fore');
  addFlag(V(0, MAIN.top + 2.1, MAIN.z + 0.05), 2.6, 2.1, 'jolly_roger_main');

  // ---- yards + sails (braced together round the mast)
  const yardSail = (mast, mz, y, w, sail) => {
    const brace = new THREE.Group();
    brace.name = `${mast}_yard_${sail.name}`;
    brace.position.set(0, y, mz);
    brace.add(spar(V(0, 0, 0.42), V(w / 2, 0, 0.42), 0.18, 0.09, m.mastLight, 'yard_p'));
    brace.add(spar(V(0, 0, 0.42), V(-w / 2, 0, 0.42), 0.18, 0.09, m.mastLight, 'yard_s'));
    const rig = new THREE.Group();
    rig.position.set(0, 0.05, 0.58);
    const canvas = squareSail(sail.top, sail.bot, sail.h, sail.billow, sail.mat, `${mast}_${sail.name}`);
    rig.add(canvas);
    brace.add(rig);
    const lifts = new RopeBuilder();
    for (const sd of SIDES) lifts.add(V(sd * w / 2, 0, 0.42), V(0, 2.4, 0), 0.03);
    brace.add(lifts.build(sm.rope, 'lifts'));
    masts.add(brace);
    parts.braces.push(brace);
    parts.sails.push({ rig, mesh: canvas });
  };
  yardSail('fore', FORE.z, FORE.yard, FORE.w, { name: 'jolly', top: 15.6, bot: 16.6, h: 13.2, billow: 2.0, mat: m.sailJolly });
  yardSail('main', MAIN.z, 15.2, 10.0, { name: 'stripes', top: 9.2, bot: 10.0, h: 8.2, billow: 1.3, mat: m.sailStripes });
  yardSail('main', MAIN.z, 17.6, 6.0, { name: 'top', top: 5.4, bot: 5.8, h: 2.2, billow: 0.5, mat: m.sailBone });

  // ---- rigging: rope-ladder shrouds (painted cards) + stays
  const ladder = (mz, topY, offs) => {
    for (const sd of SIDES) {
      const zA = mz + offs[0], zB = mz + offs[1];
      const sA = zA / HL, sB = zB / HL;
      const a = V(sd * (halfWidth(sA, gunwale(sA)) + 0.05), gunwale(sA), zA);
      const b = V(sd * (halfWidth(sB, gunwale(sB)) + 0.05), gunwale(sB), zB);
      const c = V(sd * 0.45, topY, mz - 0.35), d = V(sd * 0.45, topY, mz + 0.35);
      const card = mesh(quad(a, b, c, d), m.ropeLadder, 'shroud_ladder');
      card.renderOrder = 1;
      ropes.add(a, c, 0.045);
      ropes.add(b, d, 0.045);
    }
  };
  ladder(FORE.z, FORE.top - 2.4, [-2.4, 0.4]);
  ladder(MAIN.z, MAIN.top - 1.2, [-2.2, 0.2]);
  ropes.add(V(0, FORE.top - 2.6, FORE.z), V(0, LY + 2.2, LZ - 0.9), 0.05);                        // forestay to the lion
  ropes.add(V(0, MAIN.top - 0.5, MAIN.z), V(0, FORE.top - 3, FORE.z), 0.04);                       // main to fore
  for (const sd of SIDES) {
    const z = -11.2, s = z / HL;
    ropes.add(V(sd * 0.2, MAIN.top - 0.6, MAIN.z), V(sd * halfWidth(s, gunwale(s)), gunwale(s), z), 0.035);
  }

  // ---- cannons on the lawn deck, firing over the rail
  const guns = add(new THREE.Group(), 'cannons');
  for (const sd of SIDES) {
    const sideName = sd > 0 ? 'port' : 'starboard';
    [-0.3, -0.1, 0.12, 0.32].forEach((s, i) => {
      const y = md(s);
      const p = onHull(s, y + 0.62, sd, 0);
      const c = createCannon(sm, `cannon_${sideName}_${i}`);
      c.position.set(p.pos.x - sd * 1.2, y, p.pos.z);
      c.rotation.y = p.yaw;
      Object.assign(c.userData, { side: sideName, index: i, recoil: 0 });
      guns.add(c);
      parts.cannons[sideName].push(c);
    });
  }

  // ---- rails: white posts + rail along the bulwarks and round the stern
  for (const sd of SIDES) {
    const pts = [];
    for (let i = 0; i <= 90; i++) {
      const s = -1 + (1.9 * i) / 90;
      pts.push(V(sd * (halfWidth(s, gunwale(s)) - 0.05), gunwale(s) + 0.55, s * HL));
      if (i % 2 === 0) {
        const post = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.55, 6), m.white, 'rail_post');
        post.position.set(sd * (halfWidth(s, gunwale(s)) - 0.05), gunwale(s) + 0.27, s * HL);
      }
    }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 180, 0.08, 6), m.white, 'rail');
  }
  {
    const g = gunwale(-1), w = halfWidth(-1, g);
    const r = mesh(new THREE.BoxGeometry(w * 2, 0.14, 0.14), m.white, 'rail_stern');
    r.position.set(0, g + 0.55, -HL);
  }

  // ---- helm on the foredeck right behind the lion, rudder, lanterns
  const helm = createWheel(sm);
  helm.position.set(0, floorAt(0.75), 8.4);
  helm.rotation.y = Math.PI; // the helmsman stands aft of it, looking forward over the lion
  add(helm);
  parts.wheel = helm.userData.wheel;
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  rudder.position.set(0, 0, -HL - 0.05);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 1.4), m.planks);
  blade.position.set(0, -1.0, -0.66);
  rudder.add(blade);
  add(rudder);
  parts.rudder = rudder;
  const lanterns = add(new THREE.Group(), 'lanterns');
  const gS = gunwale(-1), lw = halfWidth(-1, gS) - 0.3;
  for (const [x, n] of [[lw, 'lantern_port'], [-lw, 'lantern_starboard']]) {
    const l = createLantern(sm, n);
    l.position.set(x, gS + 0.9, -HL + 0.1);
    lanterns.add(l);
    parts.lanterns.push(l);
  }

  // ---- lawn: the swing tree, a palm, bushes, barrels
  const props = add(new THREE.Group(), 'props');
  const cross = (mat, w, h, x, z, y = md(z / HL)) => {
    const g = new THREE.Group();
    for (const r of [0, Math.PI / 2]) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      c.position.y = h / 2;
      c.rotation.y = r;
      g.add(c);
    }
    g.position.set(x, y, z);
    props.add(g);
    return g;
  };
  // swing tree: trunk, a bushy crown, a swing on two ropes
  {
    const x = -2.4, z = -1.6, y = md(z / HL);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 3.4, 8), m.mast);
    trunk.position.set(x, y + 1.7, z);
    const branch = spar(V(x, y + 3.0, z), V(x + 1.6, y + 3.3, z), 0.14, 0.1, m.mast, 'swing_branch');
    props.add(trunk, branch);
    for (const [dx, dy, sc] of [[0, 3.2, 1], [1.1, 3.0, 0.8], [-0.8, 3.1, 0.75]]) cross(m.bush, 2.6 * sc, 1.5 * sc, x + dx, z, y + dy);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 0.35), m.planks);
    seat.position.set(x + 1.2, y + 0.9, z);
    props.add(seat);
    ropes.add(V(x + 0.9, y + 3.2, z), V(x + 0.85, y + 0.92, z), 0.02);
    ropes.add(V(x + 1.5, y + 3.25, z), V(x + 1.55, y + 0.92, z), 0.02);
  }
  cross(m.palm, 2.3, 3.7, 2.6, -2.8);
  cross(m.bush, 2.2, 1.2, 2.2, 6.3);
  cross(m.bush, 2.0, 1.1, -2.6, 6.0);
  for (const [x, z] of [[1.6, 6.8], [-2.6, -4.2]]) {
    const b = createBarrel(sm);
    b.position.set(x, md(z / HL), z);
    props.add(b);
  }

  // ---- lightning targets
  for (const [i, p] of [V(0, FORE.top + 5.3, FORE.z), V(0, MAIN.top + 2.2, MAIN.z), V(0, tower.position.y + 4.5, tower.position.z)].entries()) {
    const head = new THREE.Object3D();
    head.name = `masthead_${i}`;
    head.position.copy(p);
    body.add(head);
    parts.mastheads.push(head);
  }

  body.add(ropes.build(sm.rope, 'rigging'));
  body.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  const dynamic = new Set([...parts.braces, ...parts.flags.map((f) => f.pivot), ...parts.cannons.port, ...parts.cannons.starboard,
    parts.wheel, rudder, sunfire, parts.sunfire.jaw]);
  ship.mergeStats = mergeStatic(body, dynamic);
}
