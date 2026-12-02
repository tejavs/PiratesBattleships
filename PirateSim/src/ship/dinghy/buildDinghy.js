import * as THREE from 'three';
import { createDinghyMaterials } from './dinghyMaterials.js';
import { buildRower } from './rower.js';
import { DinghyFx } from './sprayFx.js';
import { mergeStatic } from '../mergeStatic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (t) => t * t * (3 - 2 * t);

// hull shape (boat space: waterline y = 0, +Z bow, +X port / the rower's left)
const HL = 1.6, B = 0.62;
const halfBeam = (s) => B * Math.max(0, 1 - Math.abs(s) ** 2.4) ** 0.55;
const keelY = (s) => -0.2 + 0.22 * s ** 4;
const gunY = (s) => 0.42 + 0.2 * s ** 4;
/** Half width of the hull at s (z / HL) and height y. */
const xAt = (s, y) => {
  const k = keelY(s), u = THREE.MathUtils.clamp((y - k) / (gunY(s) - k), 0, 1);
  return halfBeam(s) * Math.sin(u * Math.PI / 2) ** 0.5;
};

const LIFT = 0.22; // the boat rides high: everything inside stays above the sea surface
const SEAT_Z = -0.05, SEAT_Y = 0.25;     // the rower's thwart
const LOCK_Z = 0.3;                      // oarlocks
const INBOARD = 0.45, OUTBOARD = 1.75;   // oar: handle reach inboard of the lock, blade tip outboard

export const DINGHY_HULL = {
  halfLength: 1.75,
  beam: B,
  height: 1.8,
  engineX: 0.5,
  halfWidth: (s) => halfBeam(THREE.MathUtils.clamp(s, -1, 1)),
  floor: (s) => keelY(THREE.MathUtils.clamp(s, -1, 1)) + 0.1 + LIFT,
  gunwale: (s) => gunY(THREE.MathUtils.clamp(s, -1, 1)) + LIFT,
};

/** The planked shell: one surface from the port gunwale down round the keel and up to starboard. */
function hullGeometry(NS = 48, NU = 10) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= NS; i++) {
    const s = -1 + (2 * i) / NS;
    const k = keelY(s), g = gunY(s), w = halfBeam(s);
    for (let j = 0; j <= 2 * NU; j++) {
      const u = Math.abs(j - NU) / NU, sx = j < NU ? 1 : -1;
      pos.push(sx * w * Math.sin(u * Math.PI / 2) ** 0.5, k + (g - k) * u, s * HL);
      uv.push(i / NS, j / (2 * NU));
    }
  }
  const row = 2 * NU + 1;
  for (let i = 0; i < NS; i++) for (let j = 0; j < 2 * NU; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build the Driftwood Dinghy into `ship` (a PirateShip): a small double-ended rowing boat of
 * weathered, salt-stained oak - lapped planking, ribs and floorboards inside, three thwarts, a
 * carved scroll curling over the top of the stem and the sternpost, rope-lashed oarlocks, an iron-
 * hooped barrel lashed in the stern and a canvas sack tied with rope in the bow.
 *
 * The rower (rower.js) pulls two long oars: they sweep, dip and feather through a real stroke
 * cycle that speeds up with the boat, the blades splash in and out of the water (sprayFx.js), the
 * boat surges a little with each stroke and a bow wave peels off the stem. Stopped, he lets the
 * oars trail and sits back.
 */
export function buildDinghy(ship) {
  const m = createDinghyMaterials(ship.renderer);
  const body = ship.body;
  const parts = ship.parts;
  ship.hull = DINGHY_HULL;
  const boat = new THREE.Group();
  boat.name = 'dinghy';
  boat.position.y = LIFT;
  body.add(boat);
  const mesh = (geo, mat, parent = boat) => { const o = new THREE.Mesh(geo, mat); parent.add(o); return o; };
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const tube = (pts, r, mat, parent = boat, seg = 32) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 8), mat, parent);
  const rod = (a, b, r0, mat, parent = boat, r1 = r0) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const o = mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 10), mat, parent);
    o.position.copy(a).addScaledVector(d, 0.5);
    o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    return o;
  };

  // ---- hull shell, plank laps, gunwale rails, keel
  mesh(hullGeometry(), m.hull);
  const along = (fn, n = 40, a = -0.97, b = 0.97) => Array.from({ length: n + 1 }, (_, i) => fn(a + ((b - a) * i) / n));
  for (const sx of [-1, 1]) {
    for (const u of [0.38, 0.62, 0.84]) { // the lapped plank edges
      tube(along((s) => { const k = keelY(s); return V(sx * (halfBeam(s) * Math.sin(u * Math.PI / 2) ** 0.5 + 0.008), k + (gunY(s) - k) * u, s * HL); }), 0.012, m.woodDark, boat, 64);
    }
    tube(along((s) => V(sx * halfBeam(s), gunY(s) + 0.01, s * HL)), 0.035, m.wood, boat, 64);           // gunwale
    tube(along((s) => V(sx * (halfBeam(s) - 0.04), gunY(s) - 0.02, s * HL), 30, -0.9, 0.9), 0.022, m.woodDark, boat, 48); // inwale
  }
  tube(along((s) => V(0, keelY(s) - 0.02, s * HL)), 0.035, m.woodDark, boat, 64);                       // keel
  // stem and sternpost, each rising into a carved scroll that curls back over the boat
  for (const dir of [1, -1]) {
    const pts = [V(0, keelY(1) - 0.02, dir * HL * 0.97), V(0, 0.3, dir * (HL + 0.06)), V(0, 0.62, dir * (HL + 0.1))];
    const c = V(0, 0.78, dir * (HL + 0.02));
    for (let i = 0; i <= 24; i++) {
      const th = -0.6 + (i / 24) * Math.PI * 2.6;
      const r = 0.17 * (1 - (i / 24) * 0.78);
      pts.push(V(0, c.y + Math.sin(th) * r, c.z + dir * Math.cos(th) * r));
    }
    const post = tube(pts, 0.055, m.wood, boat, 80);
    post.scale.x = 1.3;
  }
  // ribs, floorboards, thwarts
  for (let s = -0.75; s <= 0.76; s += 0.25) {
    const pts = [];
    for (let j = 0; j <= 10; j++) {
      const u = Math.abs(j - 5) / 5, sx = j < 5 ? 1 : -1;
      const k = keelY(s), y = k + (gunY(s) - k) * u * 0.95;
      pts.push(V(sx * Math.max(0.02, xAt(s, y) - 0.03), y + 0.02, s * HL));
    }
    tube(pts, 0.022, m.woodDark, boat, 24);
  }
  for (const x of [-0.21, 0, 0.21]) at(mesh(new THREE.BoxGeometry(0.18, 0.025, 1.9), m.wood), x, -0.09, 0.02);
  for (const [z, y] of [[SEAT_Z, SEAT_Y], [-0.55, 0.27]]) {
    const w = 2 * xAt(z / HL, y) - 0.03;
    at(mesh(new THREE.BoxGeometry(w, 0.05, 0.24), m.wood), 0, y, z);
    for (const sx of [-1, 1]) at(mesh(new THREE.BoxGeometry(0.05, 0.08, 0.2), m.woodDark), sx * (w / 2 - 0.04), y - 0.06, z); // knees
  }
  // oarlocks: a wooden block on each gunwale with a lashing of rope
  const lockS = LOCK_Z / HL, lockY = gunY(lockS) + 0.05, lockX = halfBeam(lockS);
  for (const sx of [-1, 1]) {
    at(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.2), m.wood), sx * lockX, lockY - 0.03, LOCK_Z);
    for (const dz of [-0.05, 0.05]) {
      const loop = at(mesh(new THREE.TorusGeometry(0.055, 0.016, 6, 14), m.rope), sx * lockX, lockY + 0.02, LOCK_Z + dz);
      loop.rotation.y = Math.PI / 2;
    }
  }
  // cargo: an iron-hooped barrel in the stern, a canvas sack tied with rope in the bow
  const barrel = new THREE.Group();
  barrel.position.set(0, -0.07, -0.98);
  boat.add(barrel);
  const prof = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(0.2 + 0.05 * Math.sin(Math.PI * t), t * 0.62)); }
  mesh(new THREE.LatheGeometry(prof, 20), m.wood, barrel);
  at(mesh(new THREE.CircleGeometry(0.2, 20), m.woodDark, barrel), 0, 0.62, 0).rotation.x = -Math.PI / 2;
  for (const t of [0.08, 0.3, 0.7, 0.92]) {
    const r = 0.2 + 0.05 * Math.sin(Math.PI * t) + 0.006;
    at(mesh(new THREE.TorusGeometry(r, 0.012, 5, 24), m.iron, barrel), 0, t * 0.62, 0).rotation.x = Math.PI / 2;
  }
  const sack = new THREE.Group();
  sack.position.set(0, 0.06, 0.92);
  sack.rotation.set(-0.3, 0.3, 0.15);
  boat.add(sack);
  const bag = mesh(new THREE.SphereGeometry(0.28, 18, 12), m.canvas, sack);
  bag.scale.set(1.1, 0.8, 1.15);
  const neck = at(mesh(new THREE.CylinderGeometry(0.05, 0.11, 0.16, 12), m.canvas, sack), 0, 0.26, 0);
  neck.rotation.z = 0.15;
  at(mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 14), m.rope, sack), 0.01, 0.27, 0).rotation.x = Math.PI / 2;
  at(mesh(new THREE.ConeGeometry(0.1, 0.12, 8), m.canvas, sack), 0.02, 0.38, 0).rotation.x = Math.PI; // the tied-off mouth
  tube([V(0.06, 0.27, 0.02), V(0.2, 0.1, 0.14), V(0.27, -0.12, 0.05)], 0.014, m.rope, sack, 12);         // a loose rope end

  // ---- oars: yaw (sweep) group at the lock, pitch (dip) group inside it, oar along +X outboard
  const oars = [-1, 1].map((sx) => {
    const yaw = new THREE.Group();
    yaw.position.set(sx * lockX, lockY, LOCK_Z);
    boat.add(yaw);
    const pitch = new THREE.Group();
    yaw.add(pitch);
    const X = (x) => sx * x;
    rod(V(X(-INBOARD - 0.05), 0, 0), V(X(1.3), 0, 0), 0.026, m.wood, pitch);       // loom
    rod(V(X(-INBOARD - 0.1), 0, 0), V(X(-INBOARD + 0.12), 0, 0), 0.032, m.woodDark, pitch); // grip
    at(mesh(new THREE.BoxGeometry(0.5, 0.02, 0.15), m.wood, pitch), X(1.5), 0, 0);  // blade
    const tip = new THREE.Object3D();
    tip.position.set(X(1.55), 0, 0);
    pitch.add(tip);
    return { sx, yaw, pitch, tip, wet: false };
  });

  // ---- rower
  const rower = buildRower(m);
  boat.add(rower.group);

  // ---- ship hooks
  parts.rudder = new THREE.Object3D();
  parts.wheel = new THREE.Object3D();
  body.add(parts.rudder, parts.wheel);
  const head = new THREE.Object3D();
  head.position.set(0, 1.6, -0.1);
  body.add(head);
  parts.mastheads.push(head);

  body.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  ship.mergeStats = mergeStatic(boat, new Set([...oars.map((o) => o.yaw), rower.group]));

  // ---- spray (world space)
  const fx = new DinghyFx(m);
  const tipWorld = (o, waterY) => o.tip.getWorldPosition(new THREE.Vector3()).setY(waterY);
  let surge = 0;
  parts.onBoost = () => { // Oar Rush: a huge double stroke throws water everywhere
    const wy = body.position.y + 0.05;
    for (const o of oars) fx.splash(tipWorld(o, wy), { size: 2.4, drops: 22, up: 3.5 });
    fx.splash(body.localToWorld(V(0, 0, -HL)).setY(wy), { size: 2, drops: 16 });
    surge = 1;
  };
  parts.dispose = () => fx.dispose();

  // ---- per frame
  let last = null, lastYaw = 0, spd = 0, yawRate = 0, phase = 0, rest = 1, roll = 0;
  const vel = new THREE.Vector3();
  const pelvis = V(0, SEAT_Y + 0.08, SEAT_Z);
  const feet = [V(-0.14, -0.04, 0.45), V(0.14, -0.04, 0.45)];
  const hands = [new THREE.Vector3(), new THREE.Vector3()];
  const side = new THREE.Vector3();
  const D = 0.5; // share of the cycle the blades spend in the water
  parts.animate = (dt, time) => {
    if (dt <= 0) return;
    if (!fx.group.parent && ship.parent) ship.parent.add(fx.group);
    fx.group.visible = ship.visible;
    if (last) vel.set(ship.position.x - last.x, 0, ship.position.z - last.z).divideScalar(dt);
    last = (last ?? new THREE.Vector3()).copy(ship.position);
    if (vel.length() > 60) vel.set(0, 0, 0); // respawned
    const yr = wrap(ship.rotation.y - lastYaw) / dt;
    lastYaw = ship.rotation.y;
    spd += (Math.min(vel.length(), 40) - spd) * Math.min(1, dt * 4);
    yawRate += (THREE.MathUtils.clamp(yr, -3, 3) - yawRate) * Math.min(1, dt * 5);
    const boost = ship.boost ?? 0;
    const waterY = body.position.y + 0.05;
    // stroke: rate climbs with speed; stopped, the oars come to rest trailing aft
    rest = THREE.MathUtils.clamp(rest + (spd < 0.4 ? dt : -dt * 3), 0, 1);
    const rate = (0.5 + Math.min(spd, 24) * 0.05) * (1 + boost * 0.9);
    const prev = phase;
    phase = (phase + dt * rate * (1 - rest)) % 1;
    const drive = phase < D;
    const t = drive ? phase / D : (phase - D) / (1 - D);
    const sweep = drive ? -0.55 + 1.1 * smooth(t) : 0.55 - 1.1 * smooth(t);
    const dip = drive ? -0.47 : -0.47 + 0.3 * Math.sin(Math.PI * t) ** 0.6;
    const turn = THREE.MathUtils.clamp(yawRate * 0.25, -0.3, 0.3); // the inside oar holds water in a turn
    for (const o of oars) {
      const hold = Math.max(0, o.sx * turn);
      const a = THREE.MathUtils.lerp(THREE.MathUtils.lerp(sweep, 0.1, hold * 2), 0.4, rest);
      const b = THREE.MathUtils.lerp(dip, -0.3, rest);
      o.yaw.rotation.y = o.sx * a;
      o.pitch.rotation.z = o.sx * b;
      // splashes: the catch (blade in) and the release (blade out)
      const wet = rest < 0.5 && drive;
      if (wet !== o.wet && spd > 0.5) fx.splash(tipWorld(o, waterY), { size: wet ? 0.8 + boost * 0.6 : 0.5, drops: wet ? 8 : 5 });
      if (wet && Math.random() < dt * 30) fx.drop(tipWorld(o, waterY), V((Math.random() - 0.5), 0.8 + Math.random(), (Math.random() - 0.5)));
      if (!wet && !drive && t < 0.4 && Math.random() < dt * 20) // drips off the blade on the way forward
        fx.drop(o.tip.getWorldPosition(new THREE.Vector3()), V(0, -0.5, 0), 0.4);
      o.wet = wet;
      // where the handle is (boat space), for the rower's hands
      const cb = Math.cos(b);
      hands[o.sx > 0 ? 1 : 0].set(o.sx * (lockX - INBOARD * cb * Math.cos(a)), lockY - INBOARD * Math.sin(b), LOCK_Z + INBOARD * cb * Math.sin(a));
    }
    if (prev > phase) surge = Math.max(surge, 0.6);
    surge = Math.max(0, surge - dt * 1.5);
    // boat: dips its bow with each stroke and heels a touch in turns
    roll += (THREE.MathUtils.clamp(spd * yawRate * 0.01, -0.08, 0.08) - roll) * Math.min(1, dt * 4);
    boat.rotation.set(-0.03 * Math.sin(phase * Math.PI * 2) * (1 - rest) - surge * 0.04, 0, roll);
    // rower: leans into the push and back on the recovery; at rest he sits back
    const lean = THREE.MathUtils.lerp(0.08 + 0.3 * (sweep + 0.55) / 1.1, -0.1, rest);
    rower.pose({ pelvis, feet, hands, dt, time, speed: spd, pitch: lean, roll: -roll * 0.5,
      headYaw: THREE.MathUtils.lerp(-turn * 0.6, Math.sin(time * 0.3) * 0.5, rest) });
    // bow wave
    side.set(1, 0, 0).applyQuaternion(ship.quaternion);
    fx.update(dt, { bow: body.localToWorld(V(0, 0, HL + 0.05)).setY(waterY), side, vel, speed: spd, waterY });
  };
}
