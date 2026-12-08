import * as THREE from 'three';
import { signBoard } from '../sabaody/landmarks.js';
import { yagaraBull } from './yagara.js';

/**
 * Water 7 landmarks from primitives. Each builder returns { group, solids?: [{x, z, r}] (local),
 * update?(dt, time) }. Origin = ground level at the building's centre, front facing +Z.
 */
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r0, r1, h, m, n = 16) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), m);
const ball = (r, m, n = 14) => new THREE.Mesh(new THREE.SphereGeometry(r, n, Math.max(8, n - 4)), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = 4;
  return t;
}

/** Facade with rows of arched windows and shutters (tiles across a wall). */
const facadeCache = new Map();
export function facadeTexture(base = '#f0c8a0', trim = '#fff4e0', shutter = '#3f7a8a') {
  const key = base + trim + shutter;
  if (facadeCache.has(key)) return facadeCache.get(key);
  const t = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.fillStyle = trim; g.fillRect(0, 60, w, 5); g.fillRect(0, 124, w, 4);
    for (const y of [12, 76]) for (const x of [14, 72]) {
      g.fillStyle = shutter; g.fillRect(x - 6, y, 6, 36); g.fillRect(x + 36, y, 6, 36);
      g.fillStyle = trim; g.beginPath(); g.moveTo(x - 2, y + 40); g.lineTo(x - 2, y + 12); g.arc(x + 19, y + 12, 21, Math.PI, 0); g.lineTo(x + 40, y + 40); g.fill();
      g.fillStyle = '#28323c'; g.beginPath(); g.moveTo(x + 2, y + 38); g.lineTo(x + 2, y + 13); g.arc(x + 19, y + 13, 17, Math.PI, 0); g.lineTo(x + 36, y + 38); g.fill();
      g.fillStyle = '#e8eef0'; g.fillRect(x + 18, y + 2, 2, 36); g.fillRect(x + 2, y + 22, 34, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  facadeCache.set(key, t);
  return t;
}

/** Flowing-water streaks; scroll map.offset.y to make it run. */
export function flowTexture(repeat = [1, 1]) {
  return canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#3d8fc4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(230,248,255,${0.15 + Math.random() * 0.35})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 8 + Math.random() * 30);
    }
  }, repeat);
}

const M = {};
function mats() {
  if (M.ready) return M;
  Object.assign(M, {
    ready: true,
    cream: std(0xf3e6cc), peach: std(0xefc49a), red: std(0xb8402e), roof: std(0xc0442e, { roughness: 0.7 }),
    stone: std(0xb8ad98, { roughness: 0.95 }), darkStone: std(0x7e7466, { roughness: 1 }), iron: std(0x3a3d44, { metalness: 0.5, roughness: 0.5 }),
    wood: std(0x7a4a26), plank: std(0x9a6a3a), brass: std(0xd0a640, { metalness: 0.75, roughness: 0.3 }), blue: std(0x2f6fc0),
    white: std(0xf6f4ee), glass: std(0x9fd0e8, { roughness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }),
    water: std(0x3a90c8, { roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 }),
    yellow: std(0xe8c030), orange: std(0xe07a2a), steel: std(0x9aa0a8, { metalness: 0.7, roughness: 0.35 }),
    hullWood: std(0xa8743e), flagRed: std(0xb0302a, { side: THREE.DoubleSide }),
  });
  return M;
}

function flag(color, w = 3, h = 2) {
  const m = mats();
  const g = new THREE.Group();
  g.add(at(cyl(0.08, 0.08, 6, m.iron, 6), 0, 3, 0));
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std(color, { side: THREE.DoubleSide }));
  g.add(at(cloth, w / 2, 5.2, 0));
  return g;
}

/** Grand Shipyard headquarters: a long arcaded block, a central clock tower, the company sign. */
export function galleyLa() {
  const m = mats();
  const g = new THREE.Group();
  const facade = std(0xffffff, { map: facadeTexture('#f3e2c0', '#ffffff', '#2f5f8a') });
  facade.map.repeat.set(5, 2);
  const W = 44, H = 18, D = 24;
  const main = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), facade); g.add(at(main, 0, H / 2, 0));
  g.add(at(box(W + 1.5, 1, D + 1.5, m.white), 0, H + 0.5, 0));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(D / 2 + 0.6, D / 2 + 0.6, W + 1, 20, 1, false, 0, Math.PI), m.roof);
  roof.rotation.z = Math.PI / 2; roof.scale.set(0.45, 1, 1); g.add(at(roof, 0, H + 1, 0));
  // arcade along the front
  for (let i = 0; i < 9; i++) {
    const x = -W / 2 + 2.5 + i * ((W - 5) / 8);
    g.add(at(cyl(0.7, 0.8, 7, m.white, 12), x, 3.5, D / 2 + 3));
  }
  g.add(at(box(W, 1.2, 6, m.white), 0, 7.6, D / 2 + 3));
  g.add(at(box(W, 0.4, 6, m.stone), 0, 0.2, D / 2 + 3));
  // clock tower
  const tower = new THREE.Mesh(new THREE.BoxGeometry(12, 20, 12), facade); g.add(at(tower, 0, H + 10, -2));
  g.add(at(box(13, 1, 13, m.white), 0, H + 20.5, -2));
  const dome = ball(6.5, m.blue, 20); dome.scale.y = 0.8; g.add(at(dome, 0, H + 21, -2));
  g.add(at(cyl(0.3, 0.3, 6, m.brass, 8), 0, H + 29, -2));
  const clock = cyl(3.2, 3.2, 0.4, m.white, 24); clock.rotation.x = Math.PI / 2; g.add(at(clock, 0, H + 14, 4.2));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.3, 8, 24), m.brass); g.add(at(rim, 0, H + 14, 4.4));
  for (const [len, a] of [[2.4, 0.4], [1.6, 2.2]]) { const hand = box(0.25, len, 0.1, m.iron); hand.geometry.translate(0, len / 2, 0); hand.rotation.z = a; g.add(at(hand, 0, H + 14, 4.5)); }
  const sign = signBoard('GRAND  SHIPYARD', 30, 3.2, { bg: '#1f3f6a', fg: '#f2d070', border: '#d0a640', w: 1024, h: 128, font: 'bold 72px Georgia, serif' });
  g.add(at(sign, 0, 11.2, D / 2 + 6.2));
  for (const x of [-W / 2 + 1, W / 2 - 1]) g.add(at(flag(0x2f5fa8), x, H + 1.5, D / 2 - 1));
  const solids = [];
  for (const x of [-16, -5.5, 5.5, 16]) solids.push({ x, z: 0, r: 12.5 });
  return { group: g, solids };
}

/** Dock 1: a dry dock cut into a platform with a ship on the slipway, two cranes and the "1" gate. */
export function dock1({ length = 90, halfWidth = 40, basinHalf = 15 } = {}) {
  const m = mats();
  const g = new THREE.Group(); // origin: inner end of the platform at the coast, +Z out to sea
  const slabH = 14;
  for (const sx of [-1, 1]) {
    const w = halfWidth - basinHalf;
    g.add(at(box(w, slabH, length, m.stone), sx * (basinHalf + w / 2), -slabH / 2, length / 2));
    g.add(at(box(w, 0.3, length, std(0x9a8a70, { roughness: 1 })), sx * (basinHalf + w / 2), 0.05, length / 2));
    for (let z = 6; z < length; z += 12) g.add(at(cyl(0.45, 0.5, 1.2, m.iron, 10), sx * (basinHalf + 1.2), 0.6, z)); // bollards
  }
  g.add(at(box(basinHalf * 2, slabH, 10, m.stone), 0, -slabH / 2, 5));
  // slipway: timber ramp from the head of the basin down into the water
  const slip = box(10, 0.8, length - 14, m.plank);
  slip.rotation.x = Math.atan2(4.5, length - 14); g.add(at(slip, 0, -2.6, 10 + (length - 14) / 2));
  // the ship being built: keel on blocks, ribs, planking on the lower hull, scaffolding
  const ship = new THREE.Group(); ship.position.set(0, -0.5, length * 0.45); ship.rotation.x = slip.rotation.x; g.add(ship);
  ship.add(at(box(0.9, 0.9, 48, m.wood), 0, 0, 0));
  for (let i = 0; i < 13; i++) {
    const z = -22 + i * 3.7, k = 1 - Math.abs(z) / 30;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(5 * k + 1.5, 0.28, 6, 16, Math.PI), m.hullWood);
    rib.rotation.z = Math.PI; rib.scale.set(1, 1.25, 1); ship.add(at(rib, 0, 6.5 * k + 1.9, z));
  }
  for (const sx of [-1, 1]) for (let row = 0; row < 3; row++) {
    const plank = box(0.25, 1.1, 34 - row * 6, m.hullWood);
    plank.position.set(sx * (2.2 + row * 1.6), 0.9 + row * 1.05, -2); plank.rotation.z = -sx * (0.85 - row * 0.2); ship.add(plank);
  }
  ship.add(at(cyl(0.45, 0.6, 22, m.wood, 10), 0, 11, 4)); // lower mast stump
  for (const sx of [-1, 1]) for (let z = -18; z <= 18; z += 9) {
    ship.add(at(cyl(0.15, 0.15, 12, m.wood, 6), sx * 8.5, 5.5, z));
    if (z < 18) { const rail = box(0.15, 0.15, 9, m.wood); ship.add(at(rail, sx * 8.5, 9, z + 4.5)); }
  }
  // two gantry cranes on the slabs, booms over the basin
  const cranes = [];
  for (const [sx, z] of [[-1, 30], [1, 58]]) {
    const c = new THREE.Group(); c.position.set(sx * (basinHalf + 8), 0, z); g.add(c);
    for (const dx of [-1.5, 1.5]) for (const dz of [-1.5, 1.5]) c.add(at(box(0.5, 26, 0.5, m.orange), dx, 13, dz));
    for (let y = 3; y < 26; y += 4) c.add(at(box(3.5, 0.3, 3.5, m.orange), 0, y, 0));
    const jib = new THREE.Group(); jib.position.y = 26.5; c.add(jib);
    jib.add(at(box(1.2, 1.2, 4, m.yellow), 0, 0, 0));
    const arm = box(1, 1, 26, m.yellow); arm.position.set(0, 0.8, 0); arm.geometry.translate(0, 0, 9); jib.add(arm);
    jib.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    const cable = cyl(0.06, 0.06, 14, m.iron, 4); jib.add(at(cable, 0, -6.2, 19));
    jib.add(at(box(1.6, 1, 1.6, m.iron), 0, -13.5, 19));
    cranes.push(jib);
  }
  // the dock gate: twin towers, a beam and the big "1"
  for (const sx of [-1, 1]) {
    g.add(at(box(4, 26, 4, m.cream), sx * (basinHalf + 2), 13, length - 2));
    g.add(at(box(4.6, 1, 4.6, m.red), sx * (basinHalf + 2), 26.5, length - 2));
  }
  g.add(at(box(basinHalf * 2 + 8, 4, 3, m.cream), 0, 24, length - 2));
  const one = signBoard('DOCK  1', 16, 3.4, { bg: '#f3e6cc', fg: '#1f3f6a', border: '#b8402e', w: 512, h: 128 });
  g.add(at(one, 0, 24, length - 0.3));
  const disc = cyl(4.2, 4.2, 0.6, m.red, 28); disc.rotation.x = Math.PI / 2; g.add(at(disc, 0, 31, length - 2));
  const num = signBoard('1', 4.6, 4.6, { bg: '#b8402e', fg: '#ffffff', border: '#b8402e', w: 128, h: 128, font: 'bold 110px Georgia, serif' });
  g.add(at(num, 0, 31, length - 1.4));
  g.add(at(signBoard('GRAND SHIPYARD  ·  DOCK  1', 18, 2.2, { bg: '#1f3f6a', fg: '#f2d070', border: '#d0a640', w: 1024, h: 128 }), -(basinHalf + 13), 2.4, 4).rotateY(Math.PI / 2));
  const solids = [
    { x: -(basinHalf + 8), z: 30, r: 3 }, { x: basinHalf + 8, z: 58, r: 3 },
    { x: -(basinHalf + 2), z: length - 2, r: 3 }, { x: basinHalf + 2, z: length - 2, r: 3 },
  ];
  let t = 0;
  return {
    group: g, solids, cranes,
    update(dt) { t += dt; cranes.forEach((j, i) => { j.rotation.y = (i ? -Math.PI / 2 : Math.PI / 2) + Math.sin(t * 0.15 + i * 2) * 0.35; }); },
  };
}

/** Tide Station: the sea train's stop. White hall, blue roof, a clock turret, a canopy over the platform (+Z). */
export function blueStation({ canopyTo = 18 } = {}) {
  const m = mats();
  const g = new THREE.Group();
  const facade = std(0xffffff, { map: facadeTexture('#f6f2ea', '#ffffff', '#2f6fc0') });
  facade.map.repeat.set(4, 1);
  g.add(at(new THREE.Mesh(new THREE.BoxGeometry(34, 9, 10), facade), 0, 4.5, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), m.blue);
  roof.rotation.y = Math.PI / 4; roof.scale.set(26, 5, 8.5); g.add(at(roof, 0, 11.5, 0));
  g.add(at(box(6, 18, 6, m.white), 0, 9, -1));
  const cap = new THREE.Mesh(new THREE.ConeGeometry(4.6, 5, 4), m.blue); cap.rotation.y = Math.PI / 4; g.add(at(cap, 0, 20.5, -1));
  const clock = cyl(2, 2, 0.3, m.cream, 24); clock.rotation.x = Math.PI / 2; g.add(at(clock, 0, 14.5, 2.1));
  g.add(at(new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.2, 6, 24), m.brass), 0, 14.5, 2.2));
  g.add(at(signBoard('TIDE  STATION', 16, 2.4, { bg: '#2f6fc0', fg: '#ffffff', border: '#f2d070', w: 768, h: 128 }), 0, 7.6, 5.3));
  // platform canopy on iron posts out to the track
  for (let x = -15; x <= 15; x += 6) for (const z of [6, canopyTo - 2]) g.add(at(cyl(0.18, 0.22, 5.2, m.iron, 8), x, 2.6, z));
  const canopy = box(34, 0.4, canopyTo - 4, std(0x2f6fc0, { roughness: 0.6 })); g.add(at(canopy, 0, 5.4, 4 + (canopyTo - 4) / 2));
  for (const x of [-10, 0, 10]) { g.add(at(box(4, 0.3, 1, m.wood), x, 0.8, 8)); g.add(at(box(4, 0.8, 0.2, m.wood), x, 1.3, 7.6)); }
  return { group: g, solids: [{ x: -11, z: 0, r: 6.5 }, { x: 0, z: 0, r: 6.5 }, { x: 11, z: 0, r: 6.5 }] };
}

/**
 * Scrapper's House: a green gabled house with side wings, a big purple-blue tiled onion dome (two
 * turrets, gold portholes, a yellow crescent horn on top), the yellow FRANKY★HOUSE sign, segmented
 * robot arms on the left and a lattice windmill and a big disc on scaffolding on the right.
 * Front is +Z.
 */
export function frankyHouse() {
  const m = mats();
  const g = new THREE.Group();
  const clap = (base) => std(0xffffff, {
    map: canvasTex(64, 64, (c, w, h) => {
      c.fillStyle = base; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < h; y += 8) c.fillRect(0, y, w, 2);
    }, [3, 3]),
  });
  const green = clap('#6fb04a'), greenDark = clap('#4e8a36');
  const trim = std(0xf4f0e0), roofM = std(0x3e6a2c), door = std(0x6a4026), dark = std(0x1e2430);
  const gold = std(0xf2c032, { metalness: 0.5, roughness: 0.35 });
  const mauve = std(0xa07aa8), silver = std(0xd8dce2, { metalness: 0.7, roughness: 0.3 });
  const tiles = std(0xffffff, {
    roughness: 0.5,
    map: canvasTex(64, 64, (c, w, h) => {
      c.fillStyle = '#5a5ab8'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? -4 : 0; x < w; x += 8) {
        c.fillStyle = (x + y) % 16 ? '#7070d0' : '#6262c4';
        c.beginPath(); c.arc(x + 4, y + 2, 4, 0, Math.PI); c.fill();
        c.strokeStyle = 'rgba(30,30,80,0.5)'; c.stroke();
      }
    }, [18, 6]),
  });
  /** A gable roof (triangular prism) of width w along X, depth d, height h, ridge along Z. */
  const gable = (w, d, h, mat) => {
    const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); geo.translate(0, 0, -d / 2);
    return new THREE.Mesh(geo, mat);
  };
  // main house and its front gable
  g.add(at(box(14, 10, 12, green), 0, 5, 0));
  g.add(at(gable(15, 13, 5, roofM), 0, 10, 0));
  g.add(at(gable(13, 0.4, 4.2, greenDark), 0, 10.2, 6.4));
  g.add(at(box(15, 0.6, 0.8, trim), 0, 10, 6.4));
  // side wings with their own gables
  for (const sx of [-1, 1]) {
    g.add(at(box(7, 7, 10, green), sx * 10.5, 3.5, -0.5));
    const r = gable(10.6, 7.6, 3.2, roofM); r.rotation.y = Math.PI / 2; g.add(at(r, sx * 10.5, 7, -0.5));
    for (const z of [-2.5, 2]) g.add(at(box(0.2, 2.2, 1.8, dark), sx * 14.05, 4, z));
    g.add(at(box(2, 2.2, 0.2, dark), sx * 10.5, 4, 4.55));
    g.add(at(box(2.4, 0.3, 0.4, trim), sx * 10.5, 2.8, 4.6));
  }
  // double doors, windows, the sign and the star
  for (const sx of [-1, 1]) {
    g.add(at(box(1.9, 4.6, 0.3, door), sx * 1.0, 2.3, 6.1));
    g.add(at(box(2.4, 2.4, 0.2, dark), sx * 4.8, 6, 6.05));
    g.add(at(box(2.8, 0.3, 0.4, trim), sx * 4.8, 4.7, 6.1));
  }
  g.add(at(box(4.6, 0.5, 0.6, trim), 0, 4.8, 6.2));
  const sign = signBoard('SCRAPPER ★ HOUSE', 11, 2.2, { bg: '#f6d232', fg: '#3a2410', border: '#c0901c', w: 768, h: 160, font: 'bold 104px Impact, sans-serif' });
  g.add(at(sign, 0, 8.2, 6.2));
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 0.75 : 1.8; starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.4, bevelEnabled: false }), gold);
  g.add(at(star, 0, 12, 6.5));
  // the onion dome on a drum, with two turrets
  g.add(at(cyl(6.6, 6.8, 2.2, greenDark, 32), 0, 13.6, -1));
  const onion = [[0.1, 0], [6.4, 0], [7.4, 2], [7.5, 4.5], [6.6, 7], [4.6, 9.6], [2.4, 11.6], [0.9, 13.4], [0.15, 15]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(at(new THREE.Mesh(new THREE.LatheGeometry(onion, 40), tiles), 0, 14.6, -1));
  g.add(at(ball(0.6, gold, 10), 0, 29.8, -1));
  for (const sx of [-1, 1]) {
    g.add(at(cyl(1.3, 1.4, 5, greenDark, 14), sx * 6.4, 14, 3.2));
    g.add(at(cyl(0.05, 1.8, 3.4, tiles, 14), sx * 6.4, 18.2, 3.2));
    g.add(at(ball(0.3, gold, 8), sx * 6.4, 20.1, 3.2));
  }
  // two gold portholes on the dome's face
  for (const sx of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.35, 10, 24), gold);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(1.2, 20), dark);
    const p = new THREE.Group(); p.add(ring, glass);
    p.position.set(sx * 2.6, 19.4, -1 + 6.85); p.rotation.y = sx * 0.36; p.rotation.x = -0.12;
    g.add(p);
  }
  // the yellow crescent horn on top
  const horn = new THREE.Mesh(new THREE.TorusGeometry(5.2, 1.1, 12, 40, Math.PI * 1.15), std(0xf6d232, { roughness: 0.5 }));
  horn.rotation.z = Math.PI * 0.925; // opening upward, like a crescent moon on its back
  g.add(at(horn, 0, 34.5, -1));
  g.add(at(cyl(0.5, 0.7, 4, std(0xf6d232), 8), 0, 30, -1));
  // robot arms on the left: segmented mauve tubes, silver joints, crescent claws
  for (const [z, lean, reach] of [[-3, 0.15, 1], [4, -0.1, 0.85]]) {
    const arm = new THREE.Group(); arm.position.set(-17.5, 0, z); g.add(arm);
    arm.add(at(cyl(2, 2.6, 2.4, silver, 14), 0, 1.2, 0));
    let joint = new THREE.Group(); joint.position.y = 2.6; joint.rotation.z = lean; arm.add(joint);
    const segs = [[7 * reach, 0.25], [6 * reach, -0.9], [5 * reach, -0.9]];
    for (const [len, bend] of segs) {
      joint.add(ball(1.15, silver, 12));
      const tube = cyl(0.8, 0.95, len, mauve, 12); joint.add(at(tube, 0, len / 2, 0));
      for (let k = 1; k < 3; k++) joint.add(at(cyl(0.98, 0.98, 0.3, silver, 12), 0, (len * k) / 3, 0));
      const next = new THREE.Group(); next.position.y = len; next.rotation.z = bend; joint.add(next);
      joint = next;
    }
    joint.add(ball(1.1, silver, 12));
    for (const s of [-1, 1]) {
      const claw = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.35, 8, 16, Math.PI * 0.9), mauve);
      claw.rotation.set(0, Math.PI / 2, s > 0 ? 0.2 : Math.PI - 0.2);
      joint.add(at(claw, 0, 1.6, 0));
    }
  }
  // a lattice windmill on the right
  const steel = std(0x8a8f96, { metalness: 0.4, roughness: 0.5 });
  const mill = new THREE.Group(); mill.position.set(18.5, 0, -2); g.add(mill);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = box(0.35, 20.4, 0.35, steel); leg.rotation.set(dz * 0.09, 0, -dx * 0.09); mill.add(at(leg, dx * 1.6, 10, dz * 1.6));
  }
  for (let y = 2; y < 20; y += 3) {
    const w = 4.2 - y * 0.16;
    for (const [rx, rz, ry] of [[0, w / 2, 0], [0, -w / 2, 0], [w / 2, 0, Math.PI / 2], [-w / 2, 0, Math.PI / 2]]) {
      const bar = box(w, 0.2, 0.2, steel); bar.rotation.y = ry; mill.add(at(bar, rx, y, rz));
      const diag = box(0.15, 3.6, 0.15, steel); diag.rotation.set(0, ry, 0.85); mill.add(at(diag, rx, y + 1.5, rz));
    }
  }
  mill.add(at(box(1.6, 1.4, 2.4, steel), 0, 20.6, 0));
  const blades = new THREE.Group(); blades.position.set(0, 20.6, 1.6); mill.add(blades);
  blades.add(ball(0.6, silver, 10));
  for (let i = 0; i < 4; i++) {
    const b = box(1.4, 7, 0.15, std(0xe8e0cc)); b.geometry.translate(0.3, 4, 0);
    b.rotation.z = (i * Math.PI) / 2; blades.add(b);
  }
  // a big disc on wooden scaffolding
  const wood = m.wood;
  const sc = new THREE.Group(); sc.position.set(13.5, 0, -8.5); g.add(sc);
  for (const [dx, dz] of [[-2.5, -1.2], [2.5, -1.2], [-2.5, 1.2], [2.5, 1.2]]) sc.add(at(box(0.4, 13, 0.4, wood), dx, 6.5, dz));
  for (const y of [4, 8.5, 12.8]) { sc.add(at(box(5.4, 0.3, 0.3, wood), 0, y, 1.2)); sc.add(at(box(5.4, 0.3, 0.3, wood), 0, y, -1.2)); }
  for (const sx of [-1, 1]) { const x = box(0.25, 8, 0.25, wood); x.rotation.z = sx * 0.55; sc.add(at(x, 0, 6, 1.3)); }
  const disc = cyl(5.2, 5.2, 0.6, silver, 32); disc.rotation.x = Math.PI / 2; sc.add(at(disc, 0, 18, 0));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.35, 8, 32), steel); sc.add(at(rim, 0, 18, 0.1));
  const hub = cyl(0.6, 0.6, 1.2, steel, 10); hub.rotation.x = Math.PI / 2; sc.add(at(hub, 0, 18, 0));
  return {
    group: g,
    dynamic: [blades],
    update(dt) { blades.rotation.z -= dt * 1.2; },
    solids: [{ x: 0, z: 0, r: 8.5 }, { x: -10.5, z: 0, r: 5 }, { x: 10.5, z: 0, r: 5 }, { x: -17.5, z: -3, r: 2.8 }, { x: -17.5, z: 4, r: 2.8 }, { x: 18.5, z: -2, r: 2.8 }, { x: 13.5, z: -8.5, r: 3.2 }],
  };
}

/** The rental bull shop: a kiosk with a striped awning, a price board and a tank with a little bull in it. */
export function bullShop() {
  const m = mats();
  const g = new THREE.Group();
  const facade = std(0xffffff, { map: facadeTexture('#e8b07a', '#fff4e0', '#2f8a6a') });
  g.add(at(new THREE.Mesh(new THREE.BoxGeometry(10, 7, 8), facade), 0, 3.5, -1));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 10.6, 16, 1, false, 0, Math.PI), m.roof);
  roof.rotation.z = Math.PI / 2; roof.scale.set(0.5, 1, 1); g.add(at(roof, 0, 7, -1));
  const awning = box(10.5, 0.2, 3, std(0xffffff, { map: canvasTex(64, 8, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#2f8a6a'; c.fillRect(i * 8, 0, 8, 8); } }) }));
  awning.rotation.x = 0.25; g.add(at(awning, 0, 4.6, 4.1));
  g.add(at(signBoard('SEAHORSE  RENTALS  ·  2,000', 9, 1.4, { bg: '#2f8a6a', fg: '#ffffff', border: '#f2d070', w: 768, h: 128 }), 0, 6.1, 3.1));
  // tank
  const tank = new THREE.Group(); tank.position.set(-9.5, 0, 1); g.add(tank);
  tank.add(at(box(7, 0.6, 4, m.wood), 0, 0.3, 0));
  tank.add(at(box(6.8, 3.2, 3.8, m.water), 0, 2.2, 0));
  tank.add(at(box(7, 3.6, 4, m.glass), 0, 2.4, 0));
  const pet = yagaraBull({ hide: 0x6ab8d0 }); pet.scale.setScalar(0.38); pet.rotation.y = Math.PI / 2; tank.add(at(pet, 0, 1.2, 0));
  return { group: g, solids: [{ x: 0, z: -1, r: 5.5 }, { x: -9.5, z: 1, r: 3.8 }], pet };
}

/** A stone arch bridge along X: `span` end to end (landings included), deck rising `arch` m in the middle. */
export function stoneBridge(span, width = 7, arch = 2.5) {
  const m = mats();
  const g = new THREE.Group();
  const n = 14;
  const y = (x) => arch * (1 - (2 * x / span) ** 2);
  for (let i = 0; i < n; i++) {
    const x0 = -span / 2 + (span * i) / n, x1 = x0 + span / n, xm = (x0 + x1) / 2;
    const len = Math.hypot(x1 - x0, y(x1) - y(x0)) + 0.05, a = Math.atan2(y(x1) - y(x0), x1 - x0);
    const deck = box(len, 0.6, width, m.stone); deck.position.set(xm, y(xm) - 0.3, 0); deck.rotation.z = a; g.add(deck);
    for (const sz of [-1, 1]) { const par = box(len, 0.9, 0.5, m.cream); par.position.set(xm, y(xm) + 0.45, sz * (width / 2 - 0.25)); par.rotation.z = a; g.add(par); }
  }
  // the arch beneath
  const archM = new THREE.Mesh(new THREE.TorusGeometry(span * 0.36, 0.9, 6, 20, Math.PI), m.darkStone);
  archM.scale.set(1, (arch + 2.2) / (span * 0.36), 1);
  for (const sz of [-1, 1]) { const a = archM.clone(); a.position.set(0, -2.2, sz * (width / 2 - 0.6)); g.add(a); }
  return { group: g, deckY: y };
}

/**
 * The Great Fountain on the summit: a wide basin, three bowls stepping up a column, each spilling a
 * glassy dome of water onto the level below, and a tall water spire shooting from the top.
 */
export function greatFountain() {
  const m = mats();
  const g = new THREE.Group();
  const basinR = 26;
  const prof = [[basinR - 2.5, 0], [basinR + 0.5, 0], [basinR + 0.8, 1.8], [basinR - 0.4, 2], [basinR - 0.8, 0.6]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 72), m.cream));
  const pool = new THREE.Mesh(new THREE.CircleGeometry(basinR - 0.7, 56), m.water); pool.rotation.x = -Math.PI / 2; g.add(at(pool, 0, 1.2, 0));
  g.add(at(cyl(2.8, 4.2, 24, m.cream, 24), 0, 12, 0));
  const flowTex = flowTexture([10, 1]);
  const domeM = std(0xeefaff, { map: flowTex, emissive: 0x6f98b8, emissiveIntensity: 0.25, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, roughness: 0.08, metalness: 0.1 });
  const bowls = [[14, 8], [8, 16], [4, 23]];
  const lands = [basinR - 3, 12.5, 6.8]; // where each bowl's dome comes down
  let below = 1.2;
  const levels = [];
  bowls.forEach(([r, y], i) => {
    const bp = [[0.5, -1.8], [r * 0.5, -1.6], [r, 0], [r + 0.5, 0.4], [r - 0.2, 0.5], [r * 0.5, -1]].map(([x, yy]) => new THREE.Vector2(x, yy));
    g.add(at(new THREE.Mesh(new THREE.LatheGeometry(bp, 56), m.cream), 0, y, 0));
    const lip = new THREE.Mesh(new THREE.TorusGeometry(r + 0.2, 0.35, 6, 56), m.stone); lip.rotation.x = Math.PI / 2; g.add(at(lip, 0, y + 0.4, 0));
    const w = new THREE.Mesh(new THREE.CircleGeometry(r - 0.3, 44), m.water); w.rotation.x = -Math.PI / 2; g.add(at(w, 0, y + 0.2, 0));
    levels.push({ r, y });
    // the water dome: out from the rim, up a little, then down onto the level below
    const pts = [], N = 18, lift = 3.5 + i * 0.8;
    for (let k = 0; k <= N; k++) {
      const t = k / N;
      pts.push(new THREE.Vector2(r + 0.5 + (lands[i] - r - 0.5) * Math.sin((t * Math.PI) / 2), y + 0.5 + (below - y - 0.5) * t * t + lift * Math.sin(Math.PI * t) * (1 - t)));
    }
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 64), domeM));
    below = y + 0.2;
  });
  // the spire: a tall, thinning column of water from the top bowl
  const spireTex = flowTexture([4, 3]);
  const spireM = std(0xffffff, { map: spireTex, emissive: 0x9fc8e8, emissiveIntensity: 0.4, transparent: true, opacity: 0.8, depthWrite: false, roughness: 0.05 });
  const spire = [[0.05, 0], [2.6, 0], [2.1, 6], [1.5, 14], [0.9, 20], [1.6, 21.6], [0.05, 23]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(at(new THREE.Mesh(new THREE.LatheGeometry(spire, 20), spireM), 0, 23.5, 0));
  return {
    group: g, levels, basinR, dynamic: [],
    top: new THREE.Vector3(0, 24, 0),
    jet: new THREE.Vector3(0, 45, 0),
    update(dt) { flowTex.offset.y -= dt * 0.8; spireTex.offset.y -= dt * 2; },
    solids: [{ x: 0, z: 0, r: basinR + 3 }],
  };
}

/** Scrap Island junk: broken hulls, masts, crates, barrels and an old crane. Scattered by a seed. */
export function scrapPile(radius, heightAt, seed = 7, avoid = () => false) {
  const m = mats();
  let s = seed;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const g = new THREE.Group();
  const solids = [];
  const rust = std(0x7a4a2e, { roughness: 1 }), gray = std(0x6a6a66, { roughness: 1 }), rotWood = std(0x6a5038, { roughness: 1 });
  // half-sunk hulls
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28, d = 8 + r() * (radius - 18);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (avoid(x, z)) continue;
    const L = 16 + r() * 12;
    const prof = []; for (let k = 0; k <= 8; k++) { const t = k / 8; prof.push(new THREE.Vector2(Math.sin(t * Math.PI) * 4.2 + 0.1, (t - 0.5) * L)); }
    const hull = new THREE.Mesh(new THREE.LatheGeometry(prof, 14, 0, Math.PI), i % 2 ? rotWood : m.hullWood);
    hull.material.side = THREE.DoubleSide;
    hull.rotation.set(Math.PI / 2 + (r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.6, 'YXZ');
    hull.position.set(x, heightAt(x, z) + 1.2, z); g.add(hull);
    solids.push({ x, z, r: L * 0.35 });
  }
  // masts, planks, crates and barrels
  for (let i = 0; i < 110; i++) {
    const a = r() * 6.28, d = r() * (radius - 6);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (avoid(x, z)) continue;
    const y = heightAt(x, z), k = i % 4;
    if (k === 0) { const mast = cyl(0.4, 0.55, 12 + r() * 10, rotWood, 8); mast.rotation.set((r() - 0.5) * 1.6, r() * 6, (r() - 0.5) * 1.6); g.add(at(mast, x, y + 3, z)); }
    else if (k === 1) { const p = box(0.4, 0.3, 6 + r() * 5, m.plank); p.rotation.set(r() * 0.4, r() * 6, r() * 0.5); g.add(at(p, x, y + 0.5, z)); }
    else if (k === 2) { // a stack of crates
      const n = 1 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) { const c = box(2.2, 2.2, 2.2, j % 2 ? rotWood : m.wood); c.rotation.y = r() * 6; g.add(at(c, x + (r() - 0.5), y + 1.1 + j * 2.2, z + (r() - 0.5))); }
      solids.push({ x, z, r: 1.6 });
    }
    else { const b = cyl(0.8, 0.8, 1.7, rust, 10); if (r() > 0.5) b.rotation.z = Math.PI / 2; g.add(at(b, x, y + 0.85, z)); solids.push({ x, z, r: 1 }); }
  }
  // an old crane in the middle
  const [cx, cz] = avoid(6, -8) ? [-6, 8] : [6, -8], cy = heightAt(cx, cz);
  for (const dx of [-1.2, 1.2]) for (const dz of [-1.2, 1.2]) g.add(at(box(0.4, 18, 0.4, gray), cx + dx, cy + 9, cz + dz));
  for (let y = 2; y < 18; y += 3) g.add(at(box(2.8, 0.25, 2.8, gray), cx, cy + y, cz));
  const boom = box(0.8, 0.8, 18, rust); boom.geometry.translate(0, 0, 7); boom.rotation.set(-0.25, 0.8, 0); g.add(at(boom, cx, cy + 18, cz));
  solids.push({ x: cx, z: cz, r: 2.2 });
  // the anchor sign
  const sign = signBoard('SCRAP  ISLAND', 9, 1.6, { bg: '#5a3a24', fg: '#f2e6c8', border: '#2a1a10', w: 512, h: 96 });
  return { group: g, solids, sign };
}
