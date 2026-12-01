import * as THREE from 'three';
import {
  HALF_LENGTH, BULWARK, QUARTERDECK_START, FORECASTLE_START, QUARTERDECK_RAISE, FORECASTLE_RAISE,
  keelDepth, mainDeck, gunwale, hullX, floorAt,
} from './shape.js';

// planks.png holds ~12 plank rows; one tile = 3.6 m tall, 10 m long
const HULL_V = 1 / 3.6, HULL_U = 1 / 10;
// deck_planks.png: one tile = 1.25 m across the planks, 2.4 m along them
const DECK_V = 1 / 1.25, DECK_U = 1 / 2.4;

// Tints multiplied with the plank texture (<= 1 so the GLB export stays valid)
const C = {
  bottom: [0.5, 0.36, 0.27],  // darker, weathered below the waterline
  wood: [1, 1, 1],
  castle: [1, 0.96, 0.9],
};

/** One vertical slice of the hull side: [{y, color}], same vertex count at every station. */
function hullRing(s) {
  const d = keelDepth(s);
  const md = mainDeck(s);
  const gBase = md + BULWARK;
  const g = gunwale(s);
  const segs = [
    [-d, 0.3, 10, C.bottom],
    [0.3, md + 0.4, 6, C.wood],
    [md + 0.4, gBase, 4, C.wood],
    [gBase, g, 4, C.castle],
  ];
  const ring = [];
  for (const [a, b, n, col] of segs) {
    for (let k = 0; k <= n; k++) ring.push({ y: a + ((b - a) * k) / n, color: col });
  }
  return ring;
}

/** Outer hull shell, both sides plus the flat transom. */
export function buildHullGeometry(stations = 140) {
  const pos = [], uv = [], col = [], idx = [];
  const ringLen = hullRing(0).length;

  for (const side of [1, -1]) {
    const start = pos.length / 3;
    for (let i = 0; i <= stations; i++) {
      const s = -1 + (2 * i) / stations;
      const z = s * HALF_LENGTH;
      for (const { y, color } of hullRing(s)) {
        pos.push(hullX(s, y) * side, y, z);
        uv.push(z * HULL_U, y * HULL_V);
        col.push(...color);
      }
    }
    for (let i = 0; i < stations; i++) {
      for (let j = 0; j < ringLen - 1; j++) {
        const a = start + i * ringLen + j, b = a + ringLen, c = a + 1, d = b + 1;
        if (side > 0) idx.push(a, b, c, c, b, d);
        else idx.push(a, c, b, c, d, b);
      }
    }
  }

  // transom (flat stern) between the two sides at s = -1
  const ring = hullRing(-1);
  const start = pos.length / 3;
  for (const { y, color } of ring) {
    for (const side of [1, -1]) {
      const x = hullX(-1, y) * side;
      pos.push(x, y, -HALF_LENGTH);
      uv.push(x * HULL_U * 2.5, y * HULL_V);
      col.push(...color);
    }
  }
  for (let j = 0; j < ring.length - 1; j++) {
    const a = start + j * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Painted band hugging the hull between heights y0(s)..y1(s), both sides + across the transom.
 * `tile` = metres of hull per texture repeat.
 */
function hullBand(y0, y1, tile, sFrom = -1, sTo = 1, rows = 3, stations = 120) {
  const pos = [], uv = [], idx = [];
  const OUT = 0.03; // sit just proud of the planks
  for (const side of [1, -1]) {
    const start = pos.length / 3;
    for (let i = 0; i <= stations; i++) {
      const s = sFrom + ((sTo - sFrom) * i) / stations;
      const z = s * HALF_LENGTH;
      const a = y0(s), b = y1(s);
      for (let r = 0; r <= rows; r++) {
        const y = a + ((b - a) * r) / rows;
        pos.push(side * (hullX(s, y) + OUT), y, z);
        uv.push((side > 0 ? -z : z) / tile, r / rows);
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
  if (sFrom <= -1) { // across the transom
    const start = pos.length / 3;
    const a = y0(-1), b = y1(-1);
    for (let r = 0; r <= rows; r++) {
      const y = a + ((b - a) * r) / rows;
      const w = hullX(-1, y) + OUT;
      pos.push(w, y, -HALF_LENGTH - OUT, -w, y, -HALF_LENGTH - OUT);
      uv.push(0, r / rows, (2 * w) / tile, r / rows);
    }
    for (let r = 0; r < rows; r++) {
      const a2 = start + r * 2;
      idx.push(a2, a2 + 2, a2 + 1, a2 + 1, a2 + 2, a2 + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The red-and-white painted bands of the Red Hair style hull. */
export function buildHullBands(mats) {
  const group = new THREE.Group();
  group.name = 'hull_bands';
  const add = (geo, mat, name) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    group.add(m);
  };
  // thin swirl band under the rail, following the castles up and down
  add(hullBand((s) => gunwale(s) - 0.36, (s) => gunwale(s) - 0.04, 2.6, -1, 0.985), mats.bandSwirlThin, 'band_rail');
  // wide swirl band just below the gun ports
  add(hullBand((s) => mainDeck(s) - 0.62, (s) => mainDeck(s) + 0.06, 5.8, -1, 0.97), mats.bandSwirl, 'band_main');
  // plain red boot stripe near the waterline
  add(hullBand(() => 0.32, () => 0.62, 9, -1, 0.95), mats.bandRed, 'band_waterline');
  return group;
}

/** Flat deck strip between stations s0..s1 at the given floor height function. */
function deckStrip(s0, s1, yOf, steps, inset = 0.14) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= steps; i++) {
    const s = s0 + ((s1 - s0) * i) / steps;
    const z = s * HALF_LENGTH;
    const y = yOf(s);
    const hw = Math.max(hullX(s, y) - inset, 0.01);
    pos.push(-hw, y, z, hw, y, z);
    uv.push(z * DECK_U, -hw * DECK_V, z * DECK_U, hw * DECK_V);
    if (i < steps) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Vertical wall across the ship between two heights (front of the castles). */
function bulkhead(s, y0, y1) {
  const z = s * HALF_LENGTH;
  const w0 = hullX(s, y0) - 0.12, w1 = hullX(s, y1) - 0.12;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(
    [-w0, y0, z, w0, y0, z, -w1, y1, z, w1, y1, z], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(
    [-w0 * HULL_U * 2.5, y0 * HULL_V, w0 * HULL_U * 2.5, y0 * HULL_V, -w1 * HULL_U * 2.5, y1 * HULL_V, w1 * HULL_U * 2.5, y1 * HULL_V], 2));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.computeVertexNormals();
  return g;
}

/** Decks, castle floors and their front walls. */
export function buildDecks(mats) {
  const group = new THREE.Group();
  group.name = 'decks';
  const qd = QUARTERDECK_START, fc = FORECASTLE_START;

  const add = (geo, mat, name) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    group.add(m);
    return m;
  };
  add(deckStrip(qd - 0.01, fc + 0.01, mainDeck, 60), mats.deck, 'main_deck');
  add(deckStrip(-1, qd, (s) => mainDeck(s) + QUARTERDECK_RAISE, 24), mats.deck, 'quarterdeck');
  add(deckStrip(fc, 0.985, (s) => mainDeck(s) + FORECASTLE_RAISE, 24, 0.12), mats.deck, 'forecastle_deck');
  const qWall = add(bulkhead(qd, mainDeck(qd), mainDeck(qd) + QUARTERDECK_RAISE), mats.hull, 'quarterdeck_wall');
  const fWall = add(bulkhead(fc, mainDeck(fc), mainDeck(fc) + FORECASTLE_RAISE), mats.hull, 'forecastle_wall');
  for (const w of [qWall, fWall]) { // hull material uses vertex colours: give the walls plain white
    const n = w.geometry.attributes.position.count;
    w.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(1), 3));
  }

  // cabin doors in the quarterdeck wall, with red frames
  for (const x of [-1.6, 1.6]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.7, 0.06), mats.redPaint);
    frame.position.set(x, mainDeck(qd) + 0.85, qd * HALF_LENGTH + 0.03);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.5, 0.08), mats.honeyWood);
    door.position.set(x, mainDeck(qd) + 0.77, qd * HALF_LENGTH + 0.05);
    door.name = 'cabin_door';
    group.add(frame, door);
  }
  // round windows either side of the doors
  for (const x of [-3.0, 0, 3.0]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.75), mats.porthole);
    win.position.set(x, mainDeck(qd) + 1.05, qd * HALF_LENGTH + 0.06);
    group.add(win);
  }
  return group;
}

/** Red rail capping the bulwarks, plus red & white balustrades on the castles. */
export function buildRails(mats) {
  const group = new THREE.Group();
  group.name = 'rails';
  for (const side of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= 120; i++) {
      const s = -1 + (2 * i) / 120;
      const g = gunwale(s);
      pts.push(new THREE.Vector3((hullX(s, g) - 0.04) * side, g + 0.05, s * HALF_LENGTH));
    }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.12, 6), mats.redPaint);
    m.name = side > 0 ? 'rail_port' : 'rail_starboard';
    group.add(m);
  }
  const g = gunwale(-1);
  const w = hullX(-1, g);
  const stern = new THREE.Mesh(new THREE.BoxGeometry(w * 2, 0.24, 0.24), mats.redPaint);
  stern.position.set(0, g + 0.05, -HALF_LENGTH);
  stern.name = 'rail_stern';
  group.add(stern);

  // balusters: alternating red / white posts with a red hand rail
  const postGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.75, 8);
  const balustrade = (points, name) => {
    const b = new THREE.Group();
    b.name = name;
    points.forEach((p, i) => {
      const post = new THREE.Mesh(postGeo, i % 2 ? mats.whitePaint : mats.redPaint);
      post.position.copy(p).add(new THREE.Vector3(0, 0.45, 0));
      b.add(post);
    });
    const top = points.map((p) => p.clone().add(new THREE.Vector3(0, 0.86, 0)));
    b.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(top), points.length * 2, 0.07, 6), mats.redPaint));
    group.add(b);
  };
  // along the castle sides
  for (const side of [1, -1]) {
    for (const [s0, s1, name] of [[-0.99, QUARTERDECK_START - 0.02, 'balustrade_quarterdeck'], [FORECASTLE_START + 0.03, 0.95, 'balustrade_forecastle']]) {
      const pts = [];
      const n = Math.round(((s1 - s0) * HALF_LENGTH) / 0.45);
      for (let i = 0; i <= n; i++) {
        const s = s0 + ((s1 - s0) * i) / n;
        const gy = gunwale(s);
        pts.push(new THREE.Vector3(side * (hullX(s, gy) - 0.08), gy + 0.1, s * HALF_LENGTH));
      }
      balustrade(pts, `${name}_${side > 0 ? 'port' : 'starboard'}`);
    }
  }
  // across the stern
  {
    const pts = [];
    const n = Math.round((w * 2) / 0.45);
    for (let i = 0; i <= n; i++) pts.push(new THREE.Vector3(-w + 0.1 + ((2 * w - 0.2) * i) / n, g + 0.1, -HALF_LENGTH + 0.05));
    balustrade(pts, 'balustrade_stern');
  }
  // along the front edges of the castles (gaps for the stairs)
  for (const [s, y0, gaps] of [
    [QUARTERDECK_START, floorAt(QUARTERDECK_START - 0.001), [-3.0, 3.0]],
    [FORECASTLE_START, floorAt(FORECASTLE_START + 0.001), [0]],
  ]) {
    const z = s * HALF_LENGTH + (s < 0 ? 0.08 : -0.08);
    const hw = hullX(s, y0) - 0.2;
    const n = Math.floor((hw * 2) / 0.45);
    let run = [];
    for (let i = 0; i <= n; i++) {
      const x = -hw + (i * hw * 2) / n;
      if (gaps.some((gx) => Math.abs(x - gx) < 0.65)) {
        if (run.length > 1) balustrade(run, 'balustrade_front');
        run = [];
        continue;
      }
      run.push(new THREE.Vector3(x, y0 - 0.1, z));
    }
    if (run.length > 1) balustrade(run, 'balustrade_front');
  }
  return group;
}
