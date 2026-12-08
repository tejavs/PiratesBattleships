import * as THREE from 'three';
import { plankTexture, stoneTexture, signTexture, stripeTexture, dotTexture } from '../canvasTex.js';

/**
 * Sabaody landmarks, built from primitives. Each builder returns
 * { group, update?(dt, time), solids?: [{ x, z, r }] (local, for walking later) }.
 * Origin = ground level at the building's centre, entrance facing +Z.
 */

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts });
const M = {
  teal: std(0x8fc9b8), tealDark: std(0x5f9c8c), white: std(0xf1ece0), straw: std(0xe3b75a, { roughness: 1 }),
  tile: std(0xb5683a), moss: std(0x7fae3c, { roughness: 1 }), timber: std(0x5a2e3a), red: std(0x8a2a2a),
  dark: std(0x2a2430), spire: std(0x3d6ea8, { roughness: 0.5 }), iron: std(0x3a3d44, { metalness: 0.5, roughness: 0.5 }),
  greenDome: std(0x5fae64, { roughness: 0.6 }), glassBlue: std(0x6f8fd0, { roughness: 0.3 }),
  wood: std(0x7a4a26), pink: std(0xe7b6d6), pinkDeep: std(0xc56aa8), purple: std(0x6a5fc0),
  bulb: new THREE.MeshBasicMaterial({ color: 0xfff1a0 }), lamp: new THREE.MeshBasicMaterial({ color: 0xffc860 }),
};
let texed = null; // textured materials, made on first use
function T() {
  if (texed) return texed;
  texed = {
    stone: std(0xffffff, { map: stoneTexture() }),
    plank: std(0xffffff, { map: plankTexture() }),
    awning: std(0xffffff, { map: stripeTexture('#a8d84a', '#f2e04a', 12), side: THREE.DoubleSide }),
    counter: std(0xffffff, { map: dotTexture('#2f56b8', '#9fc4ff') }),
    arch: std(0xffffff, { map: dotTexture('#e9e3ff', '#8a78e0', [6, 1]), side: THREE.DoubleSide }),
  };
  return texed;
}

const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r0, r1, h, m, n = 20) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

export function signBoard(text, w, h, opts) {
  const mat = new THREE.MeshStandardMaterial({ map: signTexture(text, opts), roughness: 0.9 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), [M.wood, M.wood, M.wood, M.wood, mat, M.wood]);
  return board;
}

/** Tall slender minaret with a balcony ring and a pointed blue cap. */
function spire(height, r = 1.6) {
  const g = new THREE.Group();
  g.add(at(cyl(r, r * 1.15, height, M.teal, 14), 0, height / 2, 0));
  for (const f of [0.55, 0.85]) {
    g.add(at(cyl(r * 1.9, r * 1.6, 2.2, M.teal, 16), 0, height * f, 0));
    g.add(at(cyl(r * 2.0, r * 2.0, 0.4, M.tealDark, 16), 0, height * f + 1.3, 0));
  }
  g.add(at(new THREE.Mesh(new THREE.ConeGeometry(r * 1.2, height * 0.22, 12), M.spire), 0, height + height * 0.11, 0));
  return g;
}

/** Grove 1: the auction house - mossy tiled dome, thatched gable, arched portal, four spires. */
export function auctionHouse() {
  const g = new THREE.Group();
  const t = T();
  g.add(at(cyl(17, 18, 7, M.teal, 32), 0, 3.5, 0));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(17, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.tile);
  dome.scale.y = 0.75; g.add(at(dome, 0, 7, 0));
  for (let i = 0; i < 14; i++) { // moss creeping over the tiles
    const a = (i / 14) * Math.PI * 2 + i, e = 0.2 + ((i * 37) % 10) / 14;
    const p = new THREE.Mesh(new THREE.SphereGeometry(4 + (i % 3), 10, 6), M.moss);
    p.scale.set(1, 0.35, 1);
    p.position.set(Math.cos(a) * Math.cos(e) * 16.6, 7 + Math.sin(e) * 12.4, Math.sin(a) * Math.cos(e) * 16.6);
    p.lookAt(0, 7, 0); p.rotateX(Math.PI / 2);
    g.add(p);
  }
  // thatched gable on the front of the dome
  const tri = new THREE.Shape([new THREE.Vector2(-13, 0), new THREE.Vector2(13, 0), new THREE.Vector2(0, 11)]);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 20, bevelEnabled: false }), M.straw);
  roof.scale.set(1.1, 1.05, 1); g.add(at(roof, 0, 16, -6));
  const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.6, bevelEnabled: false }), M.timber);
  gable.scale.set(0.8, 0.8, 1); g.add(at(gable, 0, 17, 14.4));
  // arched portal with columns and the sign
  g.add(at(box(18, 12, 6, M.white), 0, 6, 16));
  g.add(at(box(6, 8, 0.5, M.dark), 0, 4, 19.1));
  for (const x of [-7.5, -4.5, 4.5, 7.5]) g.add(at(cyl(0.6, 0.6, 9, M.white, 10), x, 4.5, 19.6));
  for (const x of [-12, -8, 8, 12]) g.add(at(box(1.6, 3.6, 0.3, M.red), x, 9, 16.2 + Math.abs(x) * 0.12));
  g.add(at(signBoard('AUCTION', 9, 2.2, { bg: '#e6c9a3', fg: '#5a3418' }), 0, 13.2, 19.3));
  for (const [x, z, h] of [[-24, 4, 46], [24, 4, 46], [-17, 20, 34], [17, 20, 34]]) g.add(at(spire(h), x, 0, z));
  return { group: g, solids: [{ x: 0, z: 0, r: 18 }, { x: 0, z: 16, r: 9 }] };
}

/** Grove 13: the rip-off bar - stone drum, windowed ring, green onion dome, wooden sign. */
export function ripOffBar() {
  const g = new THREE.Group();
  const t = T();
  g.add(at(cyl(11, 11.5, 9, t.stone, 28), 0, 4.5, 0));
  g.add(at(cyl(9.6, 10.6, 5, M.white, 28), 0, 11.5, 0));
  g.add(at(cyl(10.8, 10.8, 0.6, M.tealDark, 28), 0, 14.2, 0));
  for (let i = 0; i < 10; i++) { // windows round the upper ring
    const a = (i / 10) * Math.PI * 2;
    const w = at(box(2.4, 2.6, 0.3, M.glassBlue), Math.sin(a) * 10.1, 11.6, Math.cos(a) * 10.1);
    w.rotation.y = a; g.add(w);
  }
  for (const a of [-0.9, -0.45, 0.45, 0.9]) { // arched lower windows
    const w = at(box(2, 3.4, 0.4, M.glassBlue), Math.sin(a) * 11.4, 4.2, Math.cos(a) * 11.4);
    w.rotation.y = a; g.add(w);
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10.2, 28, 16), M.greenDome);
  dome.scale.y = 1.05; g.add(at(dome, 0, 19, 0));
  g.add(at(cyl(1.2, 1.6, 4, M.white, 12), 0, 30, 0));
  g.add(at(new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.5, 12), M.greenDome), 0, 33.2, 0));
  g.add(at(box(4.2, 6, 1.2, M.wood), 0, 3, 11.4)); // door
  g.add(at(box(5, 1.4, 2, M.red), 0, 6.8, 11.6));
  const sign = signBoard("THE TIPSY BUBBLE", 15, 4.2, { bg: '#c98a52', fg: '#4a2410', w: 768, h: 200 });
  sign.rotation.x = -0.12;
  g.add(at(sign, 0, 18, 9.8));
  for (const x of [-4, 4]) g.add(at(box(0.6, 6, 0.6, M.wood), x, 15, 9.4));
  for (const x of [-4.5, 4.5]) g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), M.lamp), x, 7, 11.9));
  g.add(at(box(9, 7, 12, t.stone), -13, 3.5, -2)); // annex
  g.add(at(box(9.6, 0.8, 12.6, M.greenDome), -13, 7.4, -2));
  return { group: g, solids: [{ x: 0, z: 0, r: 12 }, { x: -13, z: -2, r: 6.5 }] };
}

/** Grove 35: the snack stall - striped umbrella, dotted counter, stacked gift boxes, banner. */
export function gramanStall() {
  const g = new THREE.Group();
  const t = T();
  g.add(at(cyl(5, 5, 2.4, t.counter, 28), 0, 1.2, 0));
  g.add(at(cyl(5.1, 5.1, 0.25, M.white, 28), 0, 2.5, 0));
  g.add(at(cyl(0.2, 0.2, 7, M.white, 8), 0, 3.5, 0));
  const awn = new THREE.Mesh(new THREE.ConeGeometry(7, 2.6, 24, 1, true), t.awning);
  g.add(at(awn, 0, 7.6, 0));
  g.add(at(cyl(7, 7, 0.7, std(0xf2e04a), 24, 1), 0, 6.1, 0));
  const colors = [0xe58ab8, 0x8e5fd0, 0xe2c24a, 0xd06070];
  for (let i = 0; i < 9; i++) g.add(at(box(1.2, 0.5, 0.8, std(colors[i % 4])), -1.8 + (i % 3) * 1.3, 2.9 + Math.floor(i / 3) * 0.55, -2.6));
  g.add(at(signBoard("HARBOUR GRILL", 8, 1.4, { bg: '#f2e04a', fg: '#a0204a', w: 768, h: 128 }), 0, 6.2, 7.05));
  const banner = at(box(1.6, 5, 0.1, std(0xc0303a)), 7, 3, 2); g.add(banner);
  g.add(at(cyl(0.1, 0.1, 6, M.wood, 6), 7.9, 3, 2));
  return { group: g, solids: [{ x: 0, z: 0, r: 5.4 }] };
}

/** Small tourist shop with a coloured roof (Groves 40s). */
export function shop(color = 0xd9734a, seed = 0) {
  const g = new THREE.Group();
  const w = 7 + (seed % 3), d = 6 + (seed % 2) * 2, h = 4.5 + (seed % 2);
  g.add(at(box(w, h, d, M.white), 0, h / 2, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.8, 3.5, 4), std(color));
  roof.rotation.y = Math.PI / 4; g.add(at(roof, 0, h + 1.7, 0));
  g.add(at(box(2, 3, 0.3, M.wood), 0, 1.5, d / 2 + 0.1));
  const awn = box(w * 0.9, 0.2, 2, T().awning); awn.rotation.x = 0.3; g.add(at(awn, 0, 3.4, d / 2 + 0.9));
  return { group: g, solids: [{ x: 0, z: 0, r: Math.max(w, d) * 0.6 }] };
}

/** Groves 32-34: park gate, bubble Ferris wheel, pirate-ship swing and a coaster circuit. */
export function themePark() {
  const g = new THREE.Group();
  const anim = [];
  // gate: pink tiered tower with a bulb-lit arch sign
  const gate = new THREE.Group();
  gate.add(at(box(26, 12, 8, M.pink), 0, 6, 0));
  gate.add(at(box(8, 9, 0.5, M.dark), 0, 4.5, 4.05));
  for (const [r, h, y] of [[6, 10, 17], [4.8, 8, 26], [3.4, 6, 33]]) gate.add(at(cyl(r, r * 1.05, h, M.pink, 20), 0, y, 0));
  gate.add(at(new THREE.Mesh(new THREE.ConeGeometry(2.6, 7, 16), M.pinkDeep), 0, 39.5, 0));
  for (const x of [-11, 11]) {
    gate.add(at(cyl(2.6, 2.8, 22, M.white, 16), x, 11, 0));
    gate.add(at(new THREE.Mesh(new THREE.ConeGeometry(3, 6, 16), M.pinkDeep), x, 25, 0));
  }
  const sign = signBoard('BUBBLE PARK', 16, 3, { bg: '#f7d7ea', fg: '#c0306a', border: '#e0408a', w: 768, h: 144 });
  gate.add(at(sign, 0, 11, 4.4));
  for (let i = 0; i <= 16; i++) gate.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 4), M.bulb), -8.5 + i * (17 / 16), 12.8, 4.7));
  g.add(at(gate, 0, 0, 52));

  // ---- rides: each has a boarding marker (a point on the grass) and board()/end()/finished()
  const rides = [];
  // a flight of steps up to height h: (x, z) is the top step, dir points up the stairs
  const steps = (x, z, h, dirX, dirZ, w = 2.4) => {
    const n = Math.max(2, Math.round(h / 0.35));
    const yaw = Math.atan2(dirX, dirZ);
    for (let i = 0; i < n; i++) {
      const back = (n - 1 - i) * 0.5;
      const s = box(w, ((i + 1) * h) / n, 0.5, M.white);
      s.position.set(x - dirX * back, ((i + 1) * h) / n / 2, z - dirZ * back);
      s.rotation.y = yaw; g.add(s);
    }
  };
  const marker = (x, z) => { const m = new THREE.Object3D(); m.position.set(x, 0, z); g.add(m); return m; };
  const rideSign = (text, x, y, z, yaw) => { const s = signBoard(text, 6, 1.4, { bg: '#f7d7ea', fg: '#c0306a', border: '#e0408a' }); s.position.set(x, y, z); s.rotation.y = yaw; g.add(s); };

  // Ferris wheel with bubble gondolas
  const wheelR = 24;
  const WX = -42, WZ = 12;
  const wheelYaw = Math.atan2(WX, WZ); // wheel plane square to the trunk: the rim never swings in towards it
  const wheel = new THREE.Group();
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.5, 8, 64), M.purple));
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(wheelR * 0.55, 0.35, 8, 48), M.purple));
  const bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, transmission: 0.0, transparent: true, opacity: 0.35, roughness: 0.05, iridescence: 1, iridescenceIOR: 1.3, depthWrite: false });
  const gondolas = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const spoke = box(0.25, wheelR, 0.25, M.iron); spoke.rotation.z = a; spoke.position.set(-Math.sin(a) * wheelR / 2, Math.cos(a) * wheelR / 2, 0);
    wheel.add(spoke);
    const gon = new THREE.Group();
    gon.add(new THREE.Mesh(new THREE.SphereGeometry(1.8, 14, 10), bubbleMat));
    gon.add(at(box(1.6, 0.25, 1.6, M.pinkDeep), 0, -1.2, 0));
    gon.position.set(Math.cos(a) * wheelR, Math.sin(a) * wheelR, 0);
    gon.userData.angle = a;
    wheel.add(gon); gondolas.push(gon);
  }
  const hub = new THREE.Group(); // turns about its own Z; `wheel` spins inside it
  hub.position.set(WX, wheelR + 6, WZ);
  hub.rotation.y = wheelYaw;
  hub.add(wheel);
  g.add(hub);
  for (const s of [-1, 1]) { // A-frame legs
    for (const d of [-1, 1]) {
      const leg = box(1, wheelR + 9, 1, M.purple);
      leg.position.set(WX + d * 7 * Math.cos(wheelYaw), (wheelR + 6) / 2, WZ - d * 7 * Math.sin(wheelYaw));
      leg.rotation.z = -d * 0.27; leg.rotation.y = wheelYaw;
      leg.position.add(new THREE.Vector3(Math.sin(wheelYaw), 0, Math.cos(wheelYaw)).multiplyScalar(s * 1.6));
      g.add(leg);
    }
  }
  // boarding deck under the lowest gondola, steps out the front
  const wnx = Math.sin(wheelYaw), wnz = Math.cos(wheelYaw);
  const deck = box(5, 4, 5, M.pink); deck.rotation.y = wheelYaw; g.add(at(deck, WX + wnx * 3.5, 2, WZ + wnz * 3.5));
  steps(WX + wnx * 6.5, WZ + wnz * 6.5, 4, -wnx, -wnz);
  rideSign('BUBBLE WHEEL', WX + wnx * 10 + wnz * 4, 3, WZ + wnz * 10 - wnx * 4, wheelYaw);
  let wheelAngle = 0, wheelSpeed = 0.08;
  const wheelRide = {
    name: 'Bubble Wheel', marker: marker(WX + wnx * 13, WZ + wnz * 13), pose: 'sit', riding: false, rode: 0, gon: null,
    board() {
      // the gondola nearest the bottom right now
      let best = gondolas[0], by = Infinity;
      for (const gon of gondolas) { const y = Math.sin(gon.userData.angle + wheelAngle); if (y < by) { by = y; best = gon; } }
      this.gon = best; this.riding = true; this.rode = 0; wheelSpeed = 0.13;
      return { seat: best, offset: new THREE.Vector3(0, -1.07, 0) };
    },
    finished() { return this.rode >= Math.PI * 2; },
    end() { this.riding = false; wheelSpeed = 0.08; },
  };
  rides.push(wheelRide);
  anim.push((dt) => {
    wheelAngle += dt * wheelSpeed;
    if (wheelRide.riding) wheelRide.rode += dt * wheelSpeed;
    wheel.rotation.z = wheelAngle;
    for (const gon of gondolas) gon.rotation.z = -wheelAngle; // keep the seats level
  });

  // pirate-ship swing ride
  const swing = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(3, 1.2, 14, 16, 1, false, 0, Math.PI), std(0xc0303a));
  hull.rotation.z = Math.PI / 2; hull.rotation.y = Math.PI / 2; hull.position.y = -13;
  swing.add(hull);
  swing.add(at(box(14, 0.5, 4, M.wood), 0, -12.6, 0));
  for (const x of [-5, 5]) { const arm = at(box(0.4, 13, 0.4, M.iron), x * 0.4, -6.5, 0); arm.rotation.z = x * 0.03; swing.add(arm); }
  const swingSeat = new THREE.Object3D(); swingSeat.position.set(1.5, -12.35, 0); swing.add(swingSeat);
  // the rig stands square to the trunk so the boat swings along the grove's edge, not into the tree
  const SX = 44, SZ = 8, swingYaw = Math.atan2(SX, SZ);
  const sOut = { x: Math.sin(swingYaw), z: Math.cos(swingYaw) };           // outward (rig's +Z)
  const sLoc = (lx, lz) => [SX + lx * Math.cos(swingYaw) + lz * sOut.x, SZ - lx * Math.sin(swingYaw) + lz * sOut.z];
  const swingRig = new THREE.Group();
  swingRig.position.set(SX, 0, SZ);
  swingRig.rotation.y = swingYaw;
  swing.position.set(0, 22, 0);
  swingRig.add(swing);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const leg = box(0.8, 24, 0.8, M.pinkDeep); leg.position.set(x * 3, 11, z * 5); leg.rotation.x = -z * 0.22; swingRig.add(leg);
  }
  g.add(swingRig);
  { const [x, z] = sLoc(0, 5); steps(x, z, 1.2, -sOut.x, -sOut.z, 3); }
  { const [x, z] = sLoc(6, 10); rideSign('SEA SWING', x, 2.5, z, swingYaw); }
  let swingT = 0, swingAmp = 0.9;
  const swingRide = {
    name: 'Sea Swing', marker: marker(...sLoc(0, 11)), pose: 'ride', riding: false, t: 0,
    board() { this.riding = true; this.t = 0; return { seat: swingSeat, offset: new THREE.Vector3(0, 0, 0) }; },
    finished() { return this.t > 24; },
    end() { this.riding = false; },
  };
  rides.push(swingRide);
  anim.push((dt) => {
    swingT += dt;
    if (swingRide.riding) swingRide.t += dt;
    // swings harder while someone's aboard: builds up, then winds down for the last few seconds
    const want = swingRide.riding ? (swingRide.t < 18 ? 1.25 : 0.35) : 0.9;
    swingAmp += (want - swingAmp) * Math.min(1, dt * 0.5);
    swing.rotation.z = Math.sin(swingT * 0.9) * swingAmp;
  });

  // coaster: a closed circuit round the grove on white posts, with a station at its lowest point
  const pts = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * 64, 12 + Math.sin(a * 3) * 6 + (i === 3 ? 10 : 0), Math.sin(a) * 64));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const trackLen = curve.getLength();
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 200, 0.5, 6, true), std(0x5b6fd8)));
  for (let i = 0; i < 24; i++) { // supports
    const p = curve.getPointAt(i / 24);
    g.add(at(cyl(0.25, 0.25, p.y, M.white, 6), p.x, p.y / 2, p.z));
  }
  let uStation = 0, yMin = Infinity, yMax = -Infinity;
  for (let i = 0; i < 400; i++) { const y = curve.getPointAt(i / 400).y; if (y < yMin) { yMin = y; uStation = i / 400; } yMax = Math.max(yMax, y); }
  const ps = curve.getPointAt(uStation);
  const out = new THREE.Vector3(ps.x, 0, ps.z).normalize();
  const platY = ps.y - 0.2;
  const plat = box(9, 0.4, 9, M.pink); plat.position.set(ps.x, platY, ps.z); plat.rotation.y = Math.atan2(out.x, out.z); g.add(plat);
  for (const [dx, dz] of [[-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5], [3.5, 3.5]]) g.add(at(cyl(0.3, 0.3, platY, M.white, 8), ps.x + dx, platY / 2, ps.z + dz));
  steps(ps.x + out.x * 5, ps.z + out.z * 5, platY, -out.x, -out.z);
  rideSign('BUBBLE COASTER', ps.x + out.x * 9 + out.z * 4, 3, ps.z + out.z * 9 - out.x * 4, Math.atan2(out.x, out.z));
  const cars = [];
  for (let i = 0; i < 4; i++) { const c = box(2.2, 1.2, 1.6, std(i % 2 ? 0xf2e04a : 0xe0408a)); g.add(c); cars.push(c); }
  const frontSeat = new THREE.Object3D(); frontSeat.position.set(0, -0.1, 0); cars[0].add(frontSeat);
  let u = (uStation + 0.5) % 1;
  const coaster = {
    name: 'Bubble Coaster', marker: marker(ps.x + out.x * (5 + platY / 0.35 * 0.5 + 2), ps.z + out.z * (5 + platY / 0.35 * 0.5 + 2)), pose: 'ride', riding: false, run: 0,
    board() { this.riding = true; this.run = 0; u = uStation; return { seat: frontSeat, offset: new THREE.Vector3(0, 0, 0) }; },
    finished() { return this.run >= 1; },
    end() { this.riding = false; },
  };
  rides.push(coaster);
  const _t = new THREE.Vector3(), _w = new THREE.Vector3();
  anim.push((dt) => {
    // speed from height: crawls over the crests, rushes through the dips
    const y = curve.getPointAt(u).y;
    const v = Math.sqrt(16 + 2 * 9.8 * Math.max(0, yMax - y)) * (coaster.riding ? 1 : 0.6);
    const du = (v * dt) / trackLen;
    u = (u + du) % 1;
    if (coaster.riding) coaster.run += du;
    g.updateMatrixWorld();
    cars.forEach((c, i) => {
      const k = (u + 1 - i * (2.6 / trackLen)) % 1;
      curve.getPointAt(k, c.position); c.position.y += 1;
      curve.getTangentAt(k, _t);
      c.lookAt(g.localToWorld(_w.copy(c.position).add(_t))); // lookAt wants world space
    });
  });

  return {
    group: g,
    update: (dt, time) => anim.forEach((f) => f(dt, time)),
    rides,
    solids: [{ x: 0, z: 52, r: 13 }, { x: -42, z: 12, r: 8 }, { x: 44, z: 8, r: 7 }],
  };
}

/** Grove 34: the dome stage - dotted arches, truss light towers, sweeping spotlights. */
export function domeStage() {
  const g = new THREE.Group();
  const t = T();
  const anim = [];
  g.add(at(box(34, 2, 18, M.dark), 0, 1, -10));
  g.add(at(cyl(9, 9, 0.3, new THREE.MeshBasicMaterial({ color: 0xbff6ff }), 32), 0, 2.2, -6));
  g.add(at(box(14, 18, 2, std(0xe9c04a)), 0, 11, -19)); // backdrop screen
  g.add(at(signBoard('BUBBLE DOME', 12, 3, { bg: '#2a2050', fg: '#ffd84a', border: '#ffd84a' }), 0, 17, -17.8));
  for (let i = 0; i < 4; i++) { // big dotted half-arches
    const arch = new THREE.Mesh(new THREE.TorusGeometry(22 + i * 2.5, 1.2, 8, 40, Math.PI), t.arch);
    arch.position.set(0, 0, -14 + i * 2); g.add(arch);
  }
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const x of [-15, -6, 6, 15]) {
    const tower = new THREE.Group();
    tower.add(at(box(2.2, 20, 2.2, M.iron), 0, 10, 0));
    for (let y = 2; y < 20; y += 3) tower.add(at(box(2.6, 0.3, 2.6, M.dark), 0, y, 0));
    const head = new THREE.Group();
    head.position.y = 20;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(6, 40, 16, 1, true), beamMat);
    cone.position.y = 20; head.add(cone);
    head.rotation.z = Math.PI; // point up, swept below
    tower.add(head);
    tower.position.set(x, 0, -4);
    g.add(tower);
    const ph = x * 0.3;
    anim.push((dt, time) => { head.rotation.z = Math.PI + Math.sin(time * 0.7 + ph) * 0.5; head.rotation.x = Math.cos(time * 0.5 + ph) * 0.35; });
  }
  return { group: g, update: (dt, time) => anim.forEach((f) => f(dt, time)), solids: [{ x: 0, z: -10, r: 17 }] };
}

/**
 * Grove 41: the berth - a pier running out from the root edge with posts, bollards and lanterns.
 * Built along -Z from the origin (the grove's edge); `length` metres out over the water.
 */
export function pier(length = 50, width = 10, label = 'GR 41  ·  BERTH') {
  const g = new THREE.Group();
  const t = T();
  const deckY = 3;
  const deck = box(width, 0.8, length, t.plank);
  deck.material = t.plank;
  g.add(at(deck, 0, deckY, -length / 2));
  for (let z = 0; z <= length; z += 8) {
    for (const x of [-width / 2 + 0.4, width / 2 - 0.4]) {
      g.add(at(cyl(0.45, 0.5, 9, M.wood, 8), x, deckY - 3.5, -z));
      if (z % 16 === 0 && z > 0) g.add(at(cyl(0.45, 0.55, 1.2, M.iron, 10), x, deckY + 1, -z)); // bollards
    }
  }
  for (const z of [length * 0.3, length * 0.65, length - 1]) {
    for (const x of [-width / 2 + 0.5, width / 2 - 0.5]) {
      g.add(at(cyl(0.12, 0.12, 4, M.iron, 6), x, deckY + 2.4, -z));
      g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), M.lamp), x, deckY + 4.6, -z));
    }
  }
  const sign = signBoard(label, 8, 1.8, { bg: '#3a6a5a', fg: '#f4f0d8', border: '#21403a' });
  g.add(at(sign, 0, deckY + 4.5, -length - 0.2));
  sign.rotation.y = Math.PI;
  for (const x of [-3.5, 3.5]) g.add(at(box(0.4, 4, 0.4, M.wood), x, deckY + 2.4, -length));
  return { group: g, deckY, length, width };
}

/**
 * Root bridge: an arched plank walkway with rope rails, built along +Z from the origin.
 * Deck height at the ends is 0 (the caller sets the base height), `arch` metres up in the middle.
 */
export function bridge(length, arch = 6, width = 4) {
  const g = new THREE.Group();
  const t = T();
  const N = Math.max(8, Math.round(length / 4));
  const yAt = (u) => Math.sin(Math.PI * u) * arch;
  const railL = [], railR = [];
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N;
    const z0 = u0 * length, z1 = u1 * length, y0 = yAt(u0), y1 = yAt(u1);
    const segLen = Math.hypot(z1 - z0, y1 - y0);
    const plank = box(width, 0.45, segLen + 0.05, t.plank);
    plank.position.set(0, (y0 + y1) / 2 - 0.22, (z0 + z1) / 2);
    plank.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
    g.add(plank);
    if (i % 2 === 0) for (const x of [-width / 2, width / 2]) g.add(at(cyl(0.12, 0.12, 1.2, M.wood, 6), x, y0 + 0.6, z0));
    railL.push(new THREE.Vector3(-width / 2, y0 + 1.15, z0));
    railR.push(new THREE.Vector3(width / 2, y0 + 1.15, z0));
  }
  railL.push(new THREE.Vector3(-width / 2, 1.15, length));
  railR.push(new THREE.Vector3(width / 2, 1.15, length));
  const rope = std(0xb8925a, { roughness: 1 });
  for (const pts of [railL, railR]) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N * 2, 0.07, 5), rope));
  for (const u of [0.25, 0.75]) { // root pylons down into the sea
    const y = yAt(u);
    g.add(at(cyl(0.9, 1.4, y + 8, M.tealDark, 8), 0, (y - 8) / 2 - 0.4, u * length));
  }
  return g;
}

/** Bubble bike ("bubble bicycle"): a light frame inside a big soap bubble. Origin at the wheels' contact point. */
export function bubbleBike() {
  const g = new THREE.Group();
  const frameM = std(0xe05a8a, { roughness: 0.4, metalness: 0.3 });
  for (const z of [-0.55, 0.55]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 18), M.dark);
    w.rotation.y = Math.PI / 2; w.position.set(0, 0.36, z); g.add(w);
  }
  const bar = (a, b) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = cyl(0.04, 0.04, d.length(), frameM, 6);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(m);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  bar(V(0, 0.36, -0.55), V(0, 0.85, -0.15)); bar(V(0, 0.85, -0.15), V(0, 0.36, 0.55));
  bar(V(0, 0.85, -0.15), V(0, 0.95, 0.45)); bar(V(0, 0.95, 0.45), V(0, 0.36, 0.55));
  bar(V(-0.28, 1.1, 0.45), V(0.28, 1.1, 0.45)); bar(V(0, 0.95, 0.45), V(0, 1.1, 0.45));
  g.add(at(box(0.2, 0.06, 0.3, M.dark), 0, 0.92, -0.2)); // seat
  // the bubble: a big shimmering sphere around rider and bike
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.7, 24, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.22, roughness: 0.05, iridescence: 1, iridescenceIOR: 1.3, depthWrite: false, side: THREE.DoubleSide }),
  );
  bubble.position.y = 1.2;
  g.add(bubble);
  g.userData.bubble = bubble;
  g.userData.seat = new THREE.Vector3(0, 0.92, -0.2);
  return g;
}
