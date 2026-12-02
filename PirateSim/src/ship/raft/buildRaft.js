import * as THREE from 'three';
import { createRaftMaterials } from './raftMaterials.js';
import { createDinghyMaterials } from '../dinghy/dinghyMaterials.js';
import { buildRaftRider } from './rider.js';
import { DinghyFx } from '../dinghy/sprayFx.js';
import { mergeStatic } from '../mergeStatic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// a coffin in plan: narrow stern, widest a third of the way forward, tapering to a narrow bow
const HL = 1.7, LIFT = 0.22;
const SWING = 0.75; // seconds for the draw-and-cut
const halfBeam = (s) => (s < 0.3 ? THREE.MathUtils.lerp(0.34, 0.72, (s + 1) / 1.3) : THREE.MathUtils.lerp(0.72, 0.24, (s - 0.3) / 0.7));
const KEEL = -0.16, GUN = 0.46;
const sideX = (w, u) => w * u ** 0.22; // near-vertical sides, a tight chine

export const RAFT_HULL = {
  halfLength: HL + 0.1,
  beam: 0.72,
  height: 4,
  engineX: 0.5,
  halfWidth: (s) => halfBeam(THREE.MathUtils.clamp(s, -1, 1)),
  floor: () => KEEL + 0.1 + LIFT,
  gunwale: () => GUN + LIFT,
};

function hullGeometry(NS = 40, NU = 8) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= NS; i++) {
    const s = -1 + (2 * i) / NS, w = halfBeam(s);
    for (let j = 0; j <= 2 * NU; j++) {
      const u = Math.abs(j - NU) / NU, sx = j < NU ? 1 : -1;
      pos.push(sx * sideX(w, u), KEEL + (GUN - KEEL) * u, s * HL);
      uv.push(i / NS, j / (2 * NU));
    }
  }
  const row = 2 * NU + 1;
  for (let i = 0; i < NS; i++) for (let j = 0; j < 2 * NU; j++) { const a = i * row + j, b = a + row; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  // flat end boards (bow and stern)
  for (const s of [-1, 1]) {
    const w = halfBeam(s), c = pos.length / 3;
    pos.push(0, (KEEL + GUN) / 2, s * HL); uv.push(0.5, 0.5);
    for (let j = 0; j <= 2 * NU; j++) {
      const u = Math.abs(j - NU) / NU, sx = j < NU ? 1 : -1;
      pos.push(sx * sideX(w, u), KEEL + (GUN - KEEL) * u, s * HL);
      uv.push(j / (2 * NU), u);
    }
    for (let j = 0; j < 2 * NU; j++) idx.push(c, c + 1 + j, c + 2 + j);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** A tattered sail hanging under the yard: festooned bottom edge, ragged notches. */
function sailGeometry(W = 2.2, H = 1.05) {
  const sh = new THREE.Shape();
  sh.moveTo(-W / 2, 0);
  sh.lineTo(W / 2, 0);
  const swags = 4;
  for (let k = swags; k > 0; k--) {
    const x1 = -W / 2 + (W * k) / swags, x0 = x1 - W / swags;
    sh.quadraticCurveTo((x0 + x1) / 2, -H * 1.25, x0 + 0.02, -H * (0.55 + 0.1 * (k % 2)));
    sh.lineTo(x0 + 0.06, -H * 0.62); // a ragged notch
  }
  sh.lineTo(-W / 2, 0);
  const geo = new THREE.ShapeGeometry(sh, 8);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + W / 2) / W, 1 + p.getY(i) / H);
  return geo;
}

/**
 * Build the Coffin Boat into `ship`: a narrow, coffin-shaped boat of dark weathered wood with worn
 * gold trim (gunwale rails, scrolling side ornaments, straps), a velvet throne in the stern, a tall
 * mast with a cross-shaped yard and bone-like gold finials flying a tattered black sail, and three
 * drippy wax candles burning with eerie green flames. The rider (rider.js) lounges on the throne.
 * Embers and green smoke drift off the candles; the sail billows; Ghost Wind makes the flames roar.
 */
export function buildRaft(ship) {
  const m = createRaftMaterials(ship.renderer);
  const body = ship.body, parts = ship.parts;
  ship.hull = RAFT_HULL;
  const boat = new THREE.Group();
  boat.name = 'raft';
  boat.position.y = LIFT;
  body.add(boat);
  const mesh = (geo, mat, parent = boat) => { const o = new THREE.Mesh(geo, mat); parent.add(o); return o; };
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const tube = (pts, r, mat, parent = boat, seg = 48) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 8), mat, parent);
  const along = (fn, n = 30) => Array.from({ length: n + 1 }, (_, i) => fn(-1 + (2 * i) / n));

  // ---- hull, floor, gold trim
  mesh(hullGeometry(), m.hull);
  at(mesh(new THREE.BoxGeometry(0.9, 0.03, HL * 1.8), m.wood), 0, KEEL + 0.06, 0).scale.x = 1;
  for (const sx of [-1, 1]) {
    tube(along((s) => V(sx * halfBeam(s), GUN + 0.01, s * HL)), 0.035, m.gold);                       // gold gunwale rail
    tube(along((s) => V(sx * (sideX(halfBeam(s), 0.55) + 0.012), KEEL + (GUN - KEEL) * (0.55 + 0.12 * Math.sin(s * 9)), s * HL), 80), 0.016, m.gold, boat, 160); // scrolling ornament
    for (const s of [-0.75, 0.0, 0.7]) at(mesh(new THREE.SphereGeometry(0.03, 8, 6), m.gold), sx * (sideX(halfBeam(s), 0.3) + 0.01), KEEL + 0.2, s * HL); // studs
  }
  for (const s of [-0.35, 0.3]) { // gold straps over the gunwales
    const w = halfBeam(s);
    for (const sx of [-1, 1]) at(mesh(new THREE.BoxGeometry(0.03, GUN - KEEL + 0.06, 0.14), m.gold), sx * (w + 0.015), (KEEL + GUN) / 2, s * HL);
  }
  for (const s of [-1, 1]) { // gold frame round the end boards
    const w = halfBeam(s);
    tube([V(-w, GUN, s * HL), V(-w, KEEL, s * HL), V(w, KEEL, s * HL), V(w, GUN, s * HL)], 0.025, m.gold, boat, 12);
  }

  // ---- throne in the stern
  const TZ = 0.05, SEAT = 0.3; // the throne sits just in front of the mast, its back against it
  const throne = new THREE.Group();
  throne.position.set(0, 0, TZ);
  boat.add(throne);
  at(mesh(new THREE.BoxGeometry(0.62, SEAT - KEEL, 0.5), m.wood, throne), 0, (SEAT + KEEL) / 2, 0);
  at(mesh(new THREE.BoxGeometry(0.56, 0.1, 0.46), m.velvet, throne), 0, SEAT + 0.05, 0.01);             // cushion
  at(mesh(new THREE.BoxGeometry(0.66, 1.15, 0.1), m.wood, throne), 0, SEAT + 0.5, -0.27);               // back
  at(mesh(new THREE.BoxGeometry(0.5, 0.9, 0.06), m.velvet, throne), 0, SEAT + 0.5, -0.2);               // padded back
  tube([V(-0.33, SEAT - 0.05, -0.22), V(-0.35, SEAT + 0.9, -0.24), V(-0.2, SEAT + 1.13, -0.24), V(0, SEAT + 1.18, -0.24),
    V(0.2, SEAT + 1.13, -0.24), V(0.35, SEAT + 0.9, -0.24), V(0.33, SEAT - 0.05, -0.22)], 0.04, m.gold, throne, 40); // gold frame
  for (const sx of [-1, 1]) { // arms
    at(mesh(new THREE.BoxGeometry(0.08, 0.3, 0.46), m.wood, throne), sx * 0.31, SEAT + 0.15, 0);
    tube([V(sx * 0.31, SEAT + 0.3, -0.22), V(sx * 0.31, SEAT + 0.34, 0.05), V(sx * 0.31, SEAT + 0.28, 0.25)], 0.035, m.gold, throne, 10);
  }

  // ---- mast with a cross-shaped yard and gold finials; the tattered black sail
  const MZ = -0.3, YARD = 2.9;
  at(mesh(new THREE.CylinderGeometry(0.06, 0.08, YARD + 0.7, 10), m.wood), 0, KEEL + (YARD + 0.7) / 2, MZ);
  for (const y of [1.2, 2.0, 2.6]) at(mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.08, 10), m.gold), 0, y, MZ);
  const yard = at(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 10), m.wood), 0, YARD, MZ);
  yard.rotation.z = Math.PI / 2;
  at(mesh(new THREE.BoxGeometry(0.62, 0.06, 0.06), m.gold), 0, 1.5, MZ + 0.04);                          // the low crossbar
  // flared ends: the yard arms and the mast top each split into two curling gold horns
  const horns = (x, y, dx, dy) => {
    at(mesh(new THREE.SphereGeometry(0.075, 10, 8), m.gold), x, y, MZ);
    for (const side of [-1, 1]) {
      const px = -dy * side, py = dx * side; // perpendicular
      tube([V(x, y, MZ), V(x + dx * 0.12 + px * 0.06, y + dy * 0.12 + py * 0.06, MZ), V(x + dx * 0.2 + px * 0.16, y + dy * 0.2 + py * 0.16, MZ),
        V(x + dx * 0.17 + px * 0.24, y + dy * 0.17 + py * 0.24, MZ)], 0.035, m.gold, boat, 10);
    }
  };
  horns(-1.25, YARD, -1, 0); horns(1.25, YARD, 1, 0);
  const TOP = KEEL + YARD + 0.7;
  horns(0, TOP, 0, 1);
  for (const sx of [-1, 1]) at(mesh(new THREE.SphereGeometry(0.03, 8, 6), m.steel), sx * 0.6, YARD, MZ + 0.05);
  const sail = mesh(sailGeometry(), m.sail);
  sail.position.set(0, YARD - 0.05, MZ + 0.07);
  const sailBase = sail.geometry.attributes.position.array.slice();

  // ---- a low rail along the stern half
  for (const sx of [-1, 1]) {
    const post = [];
    for (let i = 0; i <= 5; i++) {
      const s = -0.95 + i * 0.12, x = sx * (halfBeam(s) - 0.03);
      at(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 6), m.wood), x, GUN + 0.15, s * HL);
      post.push(V(x, GUN + 0.3, s * HL));
    }
    tube(post, 0.022, m.gold, boat, 20);
  }

  // ---- candles: one on each bow corner
  const candles = [];
  const flameMat = () => new THREE.SpriteMaterial({ map: m.flameMap, color: 0x9dffb4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const [x, z, h] of [[0.36, HL * 0.72, 0.36], [-0.36, HL * 0.72, 0.34]]) {
    const c = new THREE.Group();
    c.position.set(x, GUN, z);
    boat.add(c);
    at(mesh(new THREE.CylinderGeometry(0.07, 0.085, h, 12), m.wax, c), 0, h / 2, 0);
    for (let i = 0; i < 4; i++) { // drips running down
      const a = i * 1.7 + x * 9, len = 0.08 + (i % 3) * 0.06;
      at(mesh(new THREE.CapsuleGeometry(0.018, len, 3, 6), m.wax, c), Math.cos(a) * 0.075, h - len / 2 - 0.02, Math.sin(a) * 0.075);
    }
    at(mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.04, 12), m.wax, c), 0, 0.02, 0); // a pool of wax
    const flame = new THREE.Sprite(flameMat()), core = new THREE.Sprite(flameMat());
    core.material.color.set(0xeaffee);
    c.add(flame, core);
    candles.push({ c, h, flame, core, seed: Math.random() * 10 });
  }

  // ---- rider
  const rider = buildRaftRider(m);
  boat.add(rider.group);

  // ---- ship hooks
  parts.rudder = new THREE.Object3D();
  parts.wheel = new THREE.Object3D();
  body.add(parts.rudder, parts.wheel);
  const head = new THREE.Object3D();
  head.position.set(0, TOP + 0.5, MZ);
  body.add(head);
  parts.mastheads.push(head);
  body.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  ship.mergeStats = mergeStatic(boat, new Set([rider.group, rider.handSword, sail, ...candles.map((c) => c.c)]));

  // ---- embers + green smoke (world space), bow wave
  const fx = new DinghyFx(createDinghyMaterials(ship.renderer));
  const wisps = new THREE.Group();
  wisps.name = 'raft_wisps';
  const motes = [];
  for (let i = 0; i < 60; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: m.flameMap, color: 0x7dff9a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    s.visible = false;
    wisps.add(s);
    motes.push({ s, life: 0, max: 1, v: V(0, 0, 0), size: 0.1 });
  }
  let mk = 0, macc = 0, flare = 0;
  const mote = (p, v, life, size) => {
    const q = motes[mk = (mk + 1) % motes.length];
    q.s.position.copy(p); q.v.copy(v);
    Object.assign(q, { life, max: life, size });
    q.s.visible = true;
  };
  parts.onBoost = () => { flare = 1; };
  let swing = -1; // Phantom Slash: -1 idle, else seconds into the draw-and-swing
  parts.onAttack = (kind) => { if (kind === 'slash') swing = 0; };
  parts.dispose = () => { fx.dispose(); wisps.removeFromParent(); for (const q of motes) q.s.material.dispose(); };

  // ---- per frame
  let last = null, lastYaw = 0, spd = 0, yawRate = 0, roll = 0;
  const vel = new THREE.Vector3(), side = new THREE.Vector3(), tmp = new THREE.Vector3();
  const pelvis = V(0, SEAT + 0.16, TZ + 0.02);
  const feet = [V(-0.17, KEEL + 0.1, TZ + 0.7), V(0.17, KEEL + 0.1, TZ + 0.7)];
  const hands = [new THREE.Vector3(), new THREE.Vector3()];
  parts.animate = (dt, time) => {
    if (dt <= 0) return;
    if (!fx.group.parent && ship.parent) ship.parent.add(fx.group, wisps);
    fx.group.visible = wisps.visible = ship.visible;
    if (last) vel.set(ship.position.x - last.x, 0, ship.position.z - last.z).divideScalar(dt);
    last = (last ?? new THREE.Vector3()).copy(ship.position);
    if (vel.length() > 60) vel.set(0, 0, 0);
    const yr = wrap(ship.rotation.y - lastYaw) / dt;
    lastYaw = ship.rotation.y;
    spd += (Math.min(vel.length(), 40) - spd) * Math.min(1, dt * 4);
    yawRate += (THREE.MathUtils.clamp(yr, -3, 3) - yawRate) * Math.min(1, dt * 5);
    const boost = Math.max(ship.boost ?? 0, flare);
    flare = Math.max(0, flare - dt * 0.4);
    roll += (THREE.MathUtils.clamp(spd * yawRate * 0.01, -0.08, 0.08) - roll) * Math.min(1, dt * 4);
    boat.rotation.set(-0.015 * Math.min(1, spd / 10) + Math.sin(time * 1.3) * 0.01, 0, roll);
    // candles: flickering green flames that stream back with speed and roar with Ghost Wind
    for (const c of candles) {
      const f = 0.85 + 0.15 * Math.sin(time * 17 + c.seed) * Math.sin(time * 9.3 + c.seed * 2);
      const k = (1 + boost * 1.6) * f;
      c.flame.scale.set(0.55 * k, 0.95 * k, 1);
      c.flame.position.set(0, c.h + 0.4 * k, -Math.min(0.25, spd * 0.012));
      c.core.scale.set(0.2 * k, 0.4 * k, 1);
      c.core.position.set(0, c.h + 0.18 * k, -Math.min(0.12, spd * 0.006));
      c.flame.material.rotation = Math.sin(time * 5 + c.seed) * 0.15;
    }
    macc += dt * (6 + boost * 20);
    while (macc >= 1) {
      macc -= 1;
      const c = candles[Math.floor(Math.random() * candles.length)];
      c.c.localToWorld(tmp.set(0, c.h + 0.3, 0));
      const smoke = Math.random() < 0.35;
      mote(tmp, V((Math.random() - 0.5) * 0.4, 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4).addScaledVector(vel, 0.3),
        smoke ? 1.6 : 0.8 + Math.random() * 0.6, smoke ? 0.5 : 0.06 + Math.random() * 0.05);
    }
    for (const q of motes) {
      if (!q.s.visible) continue;
      q.life -= dt;
      if (q.life <= 0) { q.s.visible = false; continue; }
      const t = 1 - q.life / q.max;
      q.s.position.addScaledVector(q.v, dt);
      q.v.x += Math.sin(time * 3 + q.size * 50) * dt * 0.5;
      const sz = q.size * (q.size > 0.3 ? 1 + t * 3 : 1);
      q.s.scale.set(sz, sz, 1);
      q.s.material.opacity = (q.size > 0.3 ? 0.35 : 1) * Math.min(1, t * 6) * (1 - t);
    }
    // the sail billows and ripples
    const P = sail.geometry.attributes.position;
    const gust = 0.12 + Math.min(0.25, spd * 0.012) + boost * 0.15;
    for (let i = 0; i < P.count; i++) {
      const x = sailBase[i * 3], y = sailBase[i * 3 + 1];
      P.setZ(i, -gust * (-y) * 0.9 + Math.sin(time * 4 + x * 3 + y * 2) * 0.04 * -y);
    }
    P.needsUpdate = true;
    // rider: lounging back, hands on his knees, gaze sweeping the sea - or drawing the great sword
    // off his back and cutting the air in front of him (the slash flies off on the down-stroke)
    for (const [i, k] of rider.knees.entries()) hands[i].copy(k).add(V(0, 0.08, -0.04));
    let pitch = -0.12, headYaw = Math.sin(time * 0.25) * 0.6 - yawRate * 0.3;
    if (swing >= 0) {
      swing += dt;
      const t = swing / SWING;
      const s = pelvis.clone();
      // key poses for the right hand (boat space, from the pelvis): reach back over the shoulder,
      // high overhead, then a diagonal cut down across to the front-left, a beat, back to the knee
      const keys = [[0, V(-0.2, 0.55, 0)], [0.25, V(-0.18, 1.05, -0.12)], [0.42, V(-0.3, 1.15, 0.15)],
        [0.6, V(0.22, 0.45, 0.62)], [0.82, V(0.2, 0.42, 0.6)], [1, V(-0.17, 0.25, 0.42)]];
      let a = keys[0], b = keys[keys.length - 1];
      for (let i = 0; i < keys.length - 1; i++) if (t >= keys[i][0] && t <= keys[i + 1][0]) { a = keys[i]; b = keys[i + 1]; break; }
      const f = THREE.MathUtils.smoothstep((t - a[0]) / Math.max(1e-3, b[0] - a[0]), 0, 1);
      hands[0].copy(s).add(a[1].clone().lerp(b[1], f));
      pitch = t > 0.42 && t < 0.82 ? 0.25 : -0.05;
      headYaw = 0;
      if (t >= 1) swing = -1;
    }
    rider.pose({ pelvis, feet, hands, pitch, roll: -roll * 0.5, headYaw, sword: swing >= 0 ? swing / SWING : -1 });
    side.set(1, 0, 0).applyQuaternion(ship.quaternion);
    const waterY = body.position.y + 0.05;
    fx.update(dt, { bow: body.localToWorld(V(0, 0, HL)).setY(waterY), side, vel, speed: spd, waterY });
  };
}
