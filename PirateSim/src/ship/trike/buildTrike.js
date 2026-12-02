import * as THREE from 'three';
import { createTrikeMaterials } from './trikeMaterials.js';
import { buildTrikeRider } from './rider.js';
import { TrikeFx } from './smokeFx.js';
import { mergeStatic } from '../mergeStatic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// layout (chassis space: y = 0 the bottom of the tyres, +Z forward, +X the rider's left)
const RF = 0.42, FZ = 1.25;             // front wheel radius, hub z
const RR = 0.5, RX = 0.8, RZ = -0.9;    // rear wheels: radius, track (x), axle z
const HZ = 1.0;                         // steering pivot z
const GRIP = V(0.45, 1.5, -0.55);       // left grip in steering space (right mirrored)
const SEAT = V(0, 0.92, -0.27);
const PEG = V(0.3, 0.45, 0.1);

export const TRIKE_HULL = {
  halfLength: 1.75,
  beam: 1.0,
  height: 2.7,
  halfWidth: () => 0.9,
  floor: () => 0.6,
  gunwale: () => 1.0,
};

/**
 * Build the Smoke Trike into `ship` (a PirateShip): an amphibious military three-wheeler that
 * skims the sea on big knobby tyres - scratched matte green paint, a V-twin engine, a fuel tank
 * with a stencilled race number, a springer front fork with high ape-hanger bars and a round
 * headlight, two sprung leather saddles and a sissy bar, wide rear fenders with riveted rust straps,
 * and two big exhaust stacks that pour out billowing smoke (smokeFx.js). Rooster tails of spray fly
 * off the rear tyres.
 *
 * Moving parts: all three wheels spin, the fork and bars steer, the chassis bounces and rolls a
 * little in the turns, and the rider (rider.js) rides with feet on the pegs and hands on the bars -
 * idling with a hand on his knee when stopped.
 */
export function buildTrike(ship) {
  const m = createTrikeMaterials(ship.renderer);
  const body = ship.body;
  const parts = ship.parts;
  ship.hull = TRIKE_HULL;
  const chassis = new THREE.Group();
  chassis.name = 'chassis';
  body.add(chassis);
  const mesh = (geo, mat, parent = chassis) => { const o = new THREE.Mesh(geo, mat); parent.add(o); return o; };
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const tube = (pts, r, mat, parent = chassis, seg = 20) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 8), mat, parent);
  const rod = (a, b, r0, mat, parent = chassis, r1 = r0) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const o = mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 12), mat, parent);
    o.position.copy(a).addScaledVector(d, 0.5);
    o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    return o;
  };
  const rivets = (parent, pts, r = 0.018) => { for (const p of pts) at(mesh(new THREE.SphereGeometry(r, 6, 4), m.steel, parent), p.x, p.y, p.z); };

  // ---- wheels: knobby tread band, black sidewalls, green star hub
  const wheel = (parent, pos, R, W) => {
    const g = new THREE.Group();
    g.position.copy(pos);
    parent.add(g);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(R, R, W, 32, 1, true), m.tyre);
    band.rotation.z = Math.PI / 2;
    g.add(band);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.RingGeometry(R * 0.55, R, 32), m.tyreSide);
      side.rotation.y = sx * Math.PI / 2;
      side.position.x = sx * W / 2;
      g.add(side);
      const hub = new THREE.Mesh(new THREE.CircleGeometry(R * 0.56, 24), m.paint);
      hub.rotation.y = sx * Math.PI / 2;
      hub.position.x = sx * (W / 2 - 0.03);
      g.add(hub);
      for (let i = 0; i < 5; i++) { // a five-point star of bolts round the hub, like the sheet's wheels
        const a = (i / 5) * Math.PI * 2;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), m.steel);
        b.position.set(sx * (W / 2 - 0.02), Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3);
        g.add(b);
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.14, R * 0.16, 0.05, 12), m.rust);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = sx * (W / 2 - 0.005);
      g.add(cap);
    }
    return g;
  };
  const rearWheels = [-1, 1].map((sx) => wheel(chassis, V(sx * RX, RR, RZ), RR, 0.36));
  rod(V(-RX, RR, RZ), V(RX, RR, RZ), 0.045, m.rust);                                        // rear axle

  // ---- frame
  tube([V(0, 1.12, HZ - 0.05), V(0, 1.02, 0.45), V(0, 0.86, -0.15), V(0, 0.82, -0.55)], 0.04, m.paint);   // backbone
  tube([V(0, 1.0, HZ - 0.05), V(0, 0.55, 0.75), V(0, 0.3, 0.35), V(0, 0.3, -0.35), V(0, 0.55, -0.6)], 0.038, m.paint); // cradle
  for (const sx of [-1, 1]) {
    tube([V(sx * 0.12, 0.32, -0.3), V(sx * 0.3, 0.45, -0.65), V(sx * (RX - 0.2), RR, RZ)], 0.032, m.paint); // stays to the axle
    rod(V(sx * 0.12, 0.42, PEG.z), V(sx * PEG.x, PEG.y, PEG.z), 0.022, m.steel);                          // footpeg
    at(mesh(new THREE.BoxGeometry(0.06, 0.03, 0.16), m.darkSteel), sx * PEG.x, PEG.y + 0.02, PEG.z);
  }
  rod(V(0, 0.98, HZ), V(0, 1.24, HZ - 0.06), 0.05, m.paint);                                  // head tube
  // fuel tank with the stencilled number on both sides
  const tank = mesh(new THREE.SphereGeometry(0.25, 20, 12), m.paint);
  tank.scale.set(0.95, 0.68, 1.75);
  tank.position.set(0, 1.08, 0.42);
  const cap = at(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 10), m.steel), 0, 1.25, 0.5);
  cap.rotation.x = 0.1;
  for (const sx of [-1, 1]) {
    const num = mesh(new THREE.PlaneGeometry(0.34, 0.17), m.number);
    num.position.set(sx * 0.236, 1.08, 0.42);
    num.rotation.y = sx * Math.PI / 2;
  }
  // V-twin engine: crankcase, two finned cylinders, primary cover
  const crankcase = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 18), m.steel);
  crankcase.rotation.z = Math.PI / 2;
  crankcase.position.set(0, 0.45, 0.08);
  for (const [tilt, z] of [[0.45, 0.2], [-0.45, -0.05]]) {
    const cylg = new THREE.Group();
    cylg.position.set(0, 0.55, z);
    cylg.rotation.x = tilt;
    chassis.add(cylg);
    for (let i = 0; i < 7; i++) at(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.022, 16), i % 2 ? m.steel : m.darkSteel, cylg), 0, 0.05 + i * 0.045, 0);
    at(mesh(new THREE.BoxGeometry(0.2, 0.08, 0.2), m.rust, cylg), 0, 0.38, 0);
  }
  const primary = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 20), m.rust);
  primary.rotation.z = Math.PI / 2;
  primary.position.set(0.2, 0.42, -0.1);
  // saddles: rider + pillion, sprung, and a sissy bar
  for (const [z, y, w] of [[SEAT.z, SEAT.y, 1], [-0.78, 0.98, 0.85]]) {
    const s = mesh(new THREE.SphereGeometry(0.17, 16, 8), m.leather);
    s.scale.set(1.15 * w, 0.32, 1.05 * w);
    s.position.set(0, y, z);
    for (const sx of [-1, 1]) {
      const sp = at(mesh(new THREE.TorusGeometry(0.03, 0.008, 5, 10), m.steel), sx * 0.1, y - 0.07, z - 0.08);
      sp.rotation.x = Math.PI / 2;
      sp.scale.z = 2.5;
    }
  }
  tube([V(-0.17, 0.85, -0.85), V(-0.17, 1.35, -0.98), V(0, 1.45, -1.0), V(0.17, 1.35, -0.98), V(0.17, 0.85, -0.85)], 0.018, m.steel);
  // rear body between the wheels, wide fenders with riveted rust straps
  at(mesh(new THREE.BoxGeometry(1.0, 0.38, 0.95), m.paintDark), 0, 0.62, RZ + 0.05);
  rivets(chassis, [-0.4, -0.2, 0, 0.2, 0.4].map((x) => V(x, 0.82, RZ + 0.53)));
  for (const sx of [-1, 1]) {
    const fender = mesh(new THREE.CylinderGeometry(RR + 0.1, RR + 0.1, 0.46, 24, 1, true, -0.25, Math.PI * 0.95), m.paint);
    fender.rotation.z = Math.PI / 2;
    fender.position.set(sx * RX, RR, RZ); // the arc runs over the top of the wheel, open underneath
    const strap = mesh(new THREE.CylinderGeometry(RR + 0.115, RR + 0.115, 0.12, 24, 1, true, -0.25, Math.PI * 0.95), m.rust);
    strap.rotation.z = Math.PI / 2;
    strap.position.copy(fender.position);
    const pts = [];
    for (let i = 0; i < 7; i++) {
      const a = -0.25 + (i / 6) * Math.PI * 0.95;
      pts.push(V(sx * RX, RR + Math.sin(a) * (RR + 0.13), RZ + Math.cos(a) * (RR + 0.13)));
    }
    rivets(chassis, pts.map((p) => p.clone().setX(sx * RX + 0.05)).concat(pts.map((p) => p.clone().setX(sx * RX - 0.05))));
  }
  // exhaust: rust-wrapped pipes from the cylinders up into two big green stacks, tilted back
  const stackTips = [];
  for (const sx of [-1, 1]) {
    const base = V(sx * 0.3, 1.0, -0.62), top = V(sx * 0.38, 1.85, -1.12);
    tube([V(sx * 0.1, 0.62, 0.05), V(sx * 0.26, 0.5, -0.25), V(sx * 0.3, 0.75, -0.55), base], 0.045, m.rust);
    rod(base, top, 0.15, m.paint, chassis, 0.1);
    const dir = top.clone().sub(base).normalize();
    rod(top.clone().addScaledVector(dir, -0.04), top.clone().addScaledVector(dir, 0.08), 0.105, m.rust); // rusty lip
    rod(base.clone().addScaledVector(dir, 0.15), base.clone().addScaledVector(dir, 0.3), 0.16, m.rust, chassis, 0.155); // a rust band
    const tip = new THREE.Object3D();
    tip.position.copy(top).addScaledVector(dir, 0.15);
    chassis.add(tip);
    stackTips.push(tip);
  }

  // ---- steering: springer fork, front wheel + fender + number plate, headlight, ape-hanger bars
  const steer = new THREE.Group();
  steer.name = 'steer';
  steer.position.set(0, 0, HZ);
  chassis.add(steer);
  const fz = FZ - HZ;
  for (const sx of [-1, 1]) {
    rod(V(sx * 0.12, 1.2, -0.04), V(sx * 0.13, RF, fz), 0.03, m.paint, steer);
    for (let i = 0; i < 6; i++) { // fork springs
      const s = at(mesh(new THREE.TorusGeometry(0.035, 0.009, 5, 10), m.darkSteel, steer), sx * 0.122, 1.0 - i * 0.045, 0.0 + i * 0.016);
      s.rotation.x = Math.PI / 2;
    }
  }
  rod(V(-0.14, 1.2, -0.04), V(0.14, 1.2, -0.04), 0.035, m.paint, steer);
  const frontWheel = wheel(steer, V(0, RF, fz), RF, 0.24);
  const ffender = mesh(new THREE.CylinderGeometry(RF + 0.08, RF + 0.08, 0.3, 20, 1, true, -0.9, Math.PI * 0.95), m.paint, steer);
  ffender.rotation.z = Math.PI / 2;
  ffender.position.set(0, RF, fz);
  const plate = mesh(new THREE.PlaneGeometry(0.36, 0.18), m.number, steer);
  plate.position.set(0, RF + 0.38, fz + 0.32);
  plate.rotation.x = -0.6;
  const lampBody = at(mesh(new THREE.SphereGeometry(0.11, 16, 10), m.steel, steer), 0, 1.25, 0.12);
  lampBody.scale.z = 0.8;
  at(mesh(new THREE.CircleGeometry(0.09, 16), m.lamp, steer), 0, 1.25, 0.205);
  tube([V(-GRIP.x - 0.05, GRIP.y, GRIP.z), V(-0.4, 1.52, -0.4), V(-0.2, 1.6, -0.2), V(-0.12, 1.28, -0.06), V(0, 1.24, -0.04),
    V(0.12, 1.28, -0.06), V(0.2, 1.6, -0.2), V(0.4, 1.52, -0.4), V(GRIP.x + 0.05, GRIP.y, GRIP.z)], 0.018, m.steel, steer, 48);
  for (const sx of [-1, 1]) rod(V(sx * (GRIP.x - 0.07), GRIP.y, GRIP.z + 0.02), V(sx * (GRIP.x + 0.08), GRIP.y, GRIP.z - 0.02), 0.026, m.leather, steer);

  // ---- rider
  const rider = buildTrikeRider(m);
  chassis.add(rider.group);

  // ---- ship hooks
  parts.rudder = new THREE.Object3D();
  parts.wheel = new THREE.Object3D();
  body.add(parts.rudder, parts.wheel);
  const head = new THREE.Object3D();
  head.position.set(0, 2.5, -0.2);
  body.add(head);
  parts.mastheads.push(head);

  body.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const dynamic = new Set([steer, ...rearWheels, rider.group, ...stackTips]);
  ship.mergeStats = mergeStatic(chassis, dynamic);

  // ---- smoke + spray (world space)
  const fx = new TrikeFx(m);
  const tipsWorld = () => stackTips.map((t) => t.getWorldPosition(new THREE.Vector3()));
  parts.onBoost = () => fx.screen(ship, tipsWorld());
  parts.dispose = () => fx.dispose();

  // ---- per frame
  let last = null, lastYaw = 0, spd = 0, yawRate = 0, steerA = 0, roll = 0, idle = 0, rest = 0;
  const vel = new THREE.Vector3();
  const pelvis = new THREE.Vector3(), feet = [new THREE.Vector3(), new THREE.Vector3()], hands = [new THREE.Vector3(), new THREE.Vector3()];
  const grip = (sx, out) => {
    const c = Math.cos(steerA), s = Math.sin(steerA);
    const gx = sx * GRIP.x, gz = GRIP.z;
    return out.set(gx * c + gz * s, GRIP.y, HZ - gx * s + gz * c);
  };
  const KNEE = V(0.2, 0.98, 0.02);
  parts.animate = (dt, time) => {
    if (dt <= 0) return;
    if (!fx.group.parent && ship.parent) ship.parent.add(fx.group);
    fx.group.visible = ship.visible;
    if (last) vel.set(ship.position.x - last.x, 0, ship.position.z - last.z).divideScalar(dt);
    const v = vel.length();
    last = (last ?? new THREE.Vector3()).copy(ship.position);
    if (v > 60) vel.set(0, 0, 0); // respawned
    const yr = wrap(ship.rotation.y - lastYaw) / dt;
    lastYaw = ship.rotation.y;
    spd += (Math.min(v, 40) - spd) * Math.min(1, dt * 4);
    yawRate += (THREE.MathUtils.clamp(yr, -3, 3) - yawRate) * Math.min(1, dt * 5);
    const boost = ship.boost ?? 0;
    for (const w of rearWheels) w.rotation.x += (spd / RR) * dt;
    frontWheel.rotation.x += (spd / RF) * dt;
    const rud = parts.rudder.rotation.y || 0;
    steerA += (THREE.MathUtils.clamp(-rud * 0.8 + yawRate * 0.08, -0.45, 0.45) - steerA) * Math.min(1, dt * 7);
    steer.rotation.y = steerA;
    // chassis: rides on the water (tyre bottoms just in it), rolls out a little in turns, engine shake
    roll += (THREE.MathUtils.clamp(spd * yawRate * 0.012, -0.12, 0.12) - roll) * Math.min(1, dt * 4);
    chassis.rotation.set(0, 0, roll - body.rotation.z * 0.5);
    chassis.position.y = 0.1 + Math.sin(time * 31) * 0.006 * (1 + boost) + Math.sin(time * 2.3) * 0.02;
    // rider: on the pegs and bars; stopped for a while, he sits up with a hand on his knee
    idle = spd < 0.5 ? idle + dt : 0;
    rest = THREE.MathUtils.clamp(rest + (idle > 1 ? dt : -dt * 2) / 0.8, 0, 1);
    const r = THREE.MathUtils.smootherstep(rest, 0, 1);
    pelvis.set(0, SEAT.y + 0.1, SEAT.z);
    for (const [i, sx] of [-1, 1].entries()) feet[i].set(sx * PEG.x, PEG.y + 0.06, PEG.z);
    grip(-1, hands[0]);
    grip(1, hands[1]).lerp(KNEE, r);
    rider.pose({
      pelvis, feet, hands, dt, time, speed: spd + boost * 6,
      pitch: THREE.MathUtils.lerp(0.22 + boost * 0.1, 0.02, r),
      roll: -roll * 0.6,
      headYaw: THREE.MathUtils.lerp(steerA * 0.5, Math.sin(time * 0.35) * 0.6, r),
      headRoll: -roll * 0.4,
    });
    // effects
    const waterY = body.position.y + 0.15;
    const wheelsW = {
      rear: rearWheels.map((w) => w.getWorldPosition(new THREE.Vector3()).setY(waterY)),
      front: frontWheel.getWorldPosition(new THREE.Vector3()).setY(waterY),
    };
    fx.update(dt, { stacks: tipsWorld(), wheels: wheelsW, vel, throttle: Math.min(1.3, 0.2 + spd / 14) + boost * 1.4, speed: spd, waterY });
  };
}
