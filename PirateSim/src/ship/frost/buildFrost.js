import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFrostMaterials } from './frostMaterials.js';
import { buildRider } from './rider.js';
import { IceTrail, glowTexture } from './iceTrail.js';
import { mergeStatic } from '../mergeStatic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// bicycle geometry (lean space: y = 0 the ice under the tyres, +Z forward, +X the rider's left)
const R = 0.36;                       // wheel radius (28")
const RH = V(0, R, -0.53);            // rear hub
const FZ = 0.52;                      // front hub z
const BB = V(0, 0.29, -0.06);         // bottom bracket
const ST = V(0, 0.86, -0.24);         // top of the seat tube
const HZ = 0.4;                       // steering axis z
const CRANK = 0.17;                   // crank arm length
const SADDLE = V(0, 1.0, -0.27);

/** Collision / hit / float description: a bike is short and narrow. */
export const FROST_HULL = {
  halfLength: 1.0,
  beam: 0.42,
  height: 2.3,
  halfWidth: () => 0.35,
  floor: () => 0.4,
  gunwale: () => 1.1,
};

/**
 * Build the Frost Cycle into `ship` (a PirateShip): a vintage step-through bicycle (dark teal
 * double-curved frame, chrome fork, swept-back bars, sprung leather saddle, chainring, chain,
 * fenders), its rider, and the ice road it freezes as it goes (iceTrail.js). The bike never
 * touches the water: it rides on the ice laid under it, which melts away behind.
 *
 * Moving parts: both wheels spin, the crank turns (pedals stay level, chain runs), the bars steer,
 * the bike leans into turns, the rider pedals, steers, leans and - when stopped - steps off and
 * stands beside it (and hops back on when it moves). parts.animate(dt, time, waves) runs it all.
 */
export function buildFrost(ship) {
  const m = createFrostMaterials(ship.renderer);
  const body = ship.body;
  const parts = ship.parts;
  ship.hull = FROST_HULL;
  const lean = new THREE.Group(); // tilts the bike + rider into turns
  lean.name = 'lean';
  body.add(lean);
  const add = (obj, parent = lean) => { parent.add(obj); return obj; };
  const mesh = (geo, mat, parent = lean) => add(new THREE.Mesh(geo, mat), parent);
  const tube = (pts, r, mat, parent = lean, seg = 24) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 8), mat, parent);
  const rod = (a, b, r, mat, parent = lean) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const o = mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat, parent);
    o.position.copy(a).addScaledVector(d, 0.5);
    o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    return o;
  };

  // ---- frame: double-curved step-through tubes, seat tube, head tube, stays
  tube([V(0, 0.74, HZ), V(0, 0.5, 0.22), V(0, 0.33, 0.04), BB], 0.024, m.frame);                    // lower curve
  tube([V(0, 0.9, HZ - 0.01), V(0, 0.68, 0.18), V(0, 0.56, -0.02), V(0, 0.64, -0.19)], 0.02, m.frame); // upper curve
  tube([BB, V(0, 0.55, -0.15), ST], 0.024, m.frame, lean, 12);
  rod(V(0, 0.72, HZ), V(0, 1.0, HZ), 0.032, m.frame);                                               // head tube
  for (const sx of [-1, 1]) {
    rod(V(sx * 0.05, BB.y, BB.z), V(sx * 0.07, RH.y, RH.z), 0.013, m.frame);                       // chain stays
    rod(V(sx * 0.03, ST.y - 0.05, ST.z), V(sx * 0.07, RH.y + 0.02, RH.z), 0.012, m.frame);         // seat stays
  }
  const badge = mesh(new THREE.CircleGeometry(0.035, 16), m.badge);                                 // head badge
  badge.position.set(0, 0.86, HZ + 0.033);
  // rear fender (an arc over the back wheel) + rack stub
  const fender = (z, a0, a1, parent, cy) => {
    const g = new THREE.TorusGeometry(R + 0.05, 0.03, 6, 24, a1 - a0);
    g.rotateZ(a0);
    g.rotateY(Math.PI / 2);
    g.scale(1.6, 1, 1);
    const f = mesh(g, m.frame, parent);
    f.position.set(0, cy, z);
    return f;
  };
  fender(RH.z, Math.PI * 0.1, Math.PI * 0.85, lean, R);
  // seat post, sprung leather saddle
  rod(ST, V(0, SADDLE.y - 0.05, SADDLE.z + 0.01), 0.014, m.chrome);
  const saddle = mesh(new THREE.SphereGeometry(0.1, 16, 8), m.saddle);
  saddle.scale.set(1.15, 0.38, 1.25);
  saddle.position.copy(SADDLE);
  const nose = mesh(new THREE.BoxGeometry(0.06, 0.035, 0.16), m.saddle);
  nose.position.set(0, SADDLE.y + 0.005, SADDLE.z + 0.12);
  for (const sx of [-1, 1]) {
    const spring = mesh(new THREE.TorusGeometry(0.018, 0.005, 5, 10), m.chrome);
    spring.position.set(sx * 0.05, SADDLE.y - 0.045, SADDLE.z - 0.07);
    spring.rotation.x = Math.PI / 2;
    spring.scale.z = 2.2;
  }

  // ---- wheels (spin about X)
  const wheel = (parent, pos) => {
    const g = new THREE.Group();
    g.position.copy(pos);
    parent.add(g);
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(R - 0.024, 0.024, 8, 40), m.tyre);
    tyre.rotation.y = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.055, 0.011, 6, 40), m.chrome);
    rim.rotation.y = Math.PI / 2;
    const spokes = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, side = i % 2 ? 1 : -1;
      const from = V(side * 0.035, 0, 0), to = V(0, Math.cos(a) * (R - 0.06), Math.sin(a) * (R - 0.06));
      const d = new THREE.Vector3().subVectors(to, from);
      const s = new THREE.CylinderGeometry(0.0025, 0.0025, d.length(), 3);
      s.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
      s.translate(from.x + d.x / 2, from.y + d.y / 2, from.z + d.z / 2);
      spokes.push(s);
    }
    const sp = new THREE.Mesh(mergeGeometries(spokes), m.chrome);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.1, 12), m.chrome);
    hub.rotation.z = Math.PI / 2;
    g.add(tyre, rim, sp, hub);
    return g;
  };
  const rearWheel = wheel(lean, RH);
  const cog = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 14), m.chain, rearWheel);
  cog.rotation.z = Math.PI / 2;
  cog.position.x = 0.075;

  // ---- steering: fork, front wheel + fender, stem, swept-back bars with grips and brake levers
  const steer = new THREE.Group();
  steer.name = 'steer';
  steer.position.set(0, 0, HZ);
  lean.add(steer);
  const fz = FZ - HZ;
  for (const sx of [-1, 1]) tube([V(sx * 0.035, 0.74, 0), V(sx * 0.045, 0.55, 0.05), V(sx * 0.048, R, fz)], 0.013, m.chrome, steer, 10);
  rod(V(-0.05, 0.74, 0), V(0.05, 0.74, 0), 0.02, m.chrome, steer); // fork crown
  const frontWheel = wheel(steer, V(0, R, fz));
  fender(fz, Math.PI * 0.12, Math.PI * 0.78, steer, R);
  rod(V(0, 0.98, 0), V(0, 1.06, 0.03), 0.016, m.chrome, steer);     // stem
  const GRIP = V(0.3, 1.08, -0.16);                                   // left grip (steer space); right is mirrored
  tube([V(-GRIP.x, GRIP.y, GRIP.z), V(-0.2, 1.09, -0.03), V(0, 1.06, 0.03), V(0.2, 1.09, -0.03), V(GRIP.x, GRIP.y, GRIP.z)], 0.012, m.chrome, steer, 30);
  for (const sx of [-1, 1]) {
    const grip = rod(V(sx * (GRIP.x - 0.04), GRIP.y, GRIP.z + 0.02), V(sx * (GRIP.x + 0.06), GRIP.y, GRIP.z - 0.03), 0.017, m.rubber, steer);
    grip.name = 'grip';
    rod(V(sx * (GRIP.x - 0.06), GRIP.y + 0.01, GRIP.z + 0.06), V(sx * (GRIP.x + 0.04), GRIP.y - 0.03, GRIP.z + 0.09), 0.006, m.chrome, steer); // brake lever
  }
  const lamp = mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.07, 12), m.chrome, steer);
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0, 0.9, 0.07);
  const glass = mesh(new THREE.CircleGeometry(0.036, 12), m.lens, steer);
  glass.position.set(0, 0.9, 0.106);

  // ---- crank: chainring + arms turn; pedals stay level; the chain runs round ring and cog
  const crank = new THREE.Group();
  crank.name = 'crank';
  crank.position.copy(BB);
  lean.add(crank);
  const ring = mesh(new THREE.PlaneGeometry(0.25, 0.25), m.chainring, crank);
  ring.rotation.y = Math.PI / 2;
  ring.position.x = 0.075;
  const spindle = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 10), m.chrome, crank);
  spindle.rotation.z = Math.PI / 2;
  const pedals = [];
  for (const sx of [-1, 1]) { // right arm down, left arm up at angle 0
    const dir = sx < 0 ? -1 : 1;
    const arm = mesh(new THREE.BoxGeometry(0.018, CRANK, 0.03), m.chrome, crank);
    arm.position.set(sx * 0.11, (dir * CRANK) / 2, 0);
    const pedal = new THREE.Group();
    pedal.position.set(sx * 0.15, dir * CRANK, 0);
    crank.add(pedal);
    mesh(new THREE.BoxGeometry(0.1, 0.022, 0.065), m.rubber, pedal);
    pedals.push(pedal);
  }
  // chain: links on a loop round the chainring (r 0.11) and the cog (r 0.045), in the x = 0.075 plane
  const loop = [];
  {
    const r1 = 0.11, r2 = 0.045, A = BB, B = RH;
    for (let i = 0; i <= 20; i++) { const a = Math.PI / 2 - (i / 20) * Math.PI; loop.push(V(0.075, A.y + Math.sin(a) * r1, A.z + Math.cos(a) * r1)); } // front of the ring, top -> bottom
    for (let i = 0; i <= 20; i++) { const a = -Math.PI / 2 - (i / 20) * Math.PI; loop.push(V(0.075, B.y + Math.sin(a) * r2, B.z + Math.cos(a) * r2)); } // back of the cog, bottom -> top
  }
  const chainCurve = new THREE.CatmullRomCurve3(loop, true);
  const LINKS = 64;
  const links = new THREE.InstancedMesh(new THREE.BoxGeometry(0.008, 0.008, 0.02), m.chain, LINKS);
  links.name = 'chain';
  links.frustumCulled = false;
  lean.add(links);
  const placeChain = (() => {
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), t = new THREE.Vector3(), one = V(1, 1, 1);
    return (offset) => {
      for (let i = 0; i < LINKS; i++) {
        const u = (((i / LINKS) + offset) % 1 + 1) % 1;
        chainCurve.getPointAt(u, p);
        chainCurve.getTangentAt(u, t);
        q.setFromUnitVectors(V(0, 0, 1), t);
        links.setMatrixAt(i, mtx.compose(p, q, one));
      }
      links.instanceMatrix.needsUpdate = true;
    };
  })();
  placeChain(0);
  const chainLen = chainCurve.getLength();

  // ---- the subtle blue glow on the ice under the bike
  const glow = mesh(new THREE.PlaneGeometry(1.6, 2.8), new THREE.MeshBasicMaterial({
    map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x9fd8ff,
  }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.03;
  glow.renderOrder = 4;

  // ---- rider
  const rider = buildRider(m);
  lean.add(rider.group);

  // ---- ship hooks: rudder/wheel dummies, a "masthead" over the rider's head
  parts.rudder = new THREE.Object3D();
  parts.wheel = new THREE.Object3D();
  body.add(parts.rudder, parts.wheel);
  const head = new THREE.Object3D();
  head.position.set(0, 2.3, 0);
  body.add(head);
  parts.mastheads.push(head);
  parts.steer = steer;

  body.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) o.castShadow = o.receiveShadow = true; });
  glow.castShadow = glow.receiveShadow = false;
  const dynamic = new Set([steer, rearWheel, crank, links, glow, rider.group]);
  ship.mergeStats = mergeStatic(lean, dynamic);

  // ---- the ice road (world space: added to the ship's parent on the first frame)
  const trail = new IceTrail(m);
  parts.onBoost = () => trail.burst(ship);
  parts.dispose = () => trail.dispose();

  // ---- per frame (ours and remote bikes alike: driven by how the bike actually moves)
  let last = null, lastYaw = 0, spd = 0, yawRate = 0, crankA = 0, leanA = 0, steerA = 0, idle = 0, off = 0;
  const pelvis = new THREE.Vector3(), feet = [new THREE.Vector3(), new THREE.Vector3()], hands = [new THREE.Vector3(), new THREE.Vector3()];
  const ride = { pelvis: new THREE.Vector3(), feet: [new THREE.Vector3(), new THREE.Vector3()], hands: [new THREE.Vector3(), new THREE.Vector3()] };
  const STAND = { pelvis: V(0.64, 1.04, -0.04), feet: [V(0.53, 0.09, -0.04), V(0.76, 0.09, -0.01)], hand: V(0.9, 0.86, -0.02) };
  const grip = (sx, out) => { // a grip's position in lean space, turned with the bars
    const c = Math.cos(steerA), s = Math.sin(steerA);
    const gx = sx * GRIP.x, gz = GRIP.z;
    return out.set(gx * c + gz * s, GRIP.y, HZ - gx * s + gz * c);
  };
  parts.animate = (dt, time, waves) => {
    if (dt <= 0) return;
    if (!trail.group.parent && ship.parent) ship.parent.add(trail.group);
    trail.group.visible = ship.visible;
    // how the bike is moving
    const v = last ? Math.hypot(ship.position.x - last.x, ship.position.z - last.z) / dt : 0;
    last = (last ?? new THREE.Vector3()).copy(ship.position);
    const yr = wrap(ship.rotation.y - lastYaw) / dt;
    lastYaw = ship.rotation.y;
    spd += (Math.min(v, 40) - spd) * Math.min(1, dt * 4);
    yawRate += (THREE.MathUtils.clamp(yr, -3, 3) - yawRate) * Math.min(1, dt * 5);
    const boost = ship.boost ?? 0;
    // on or off the bike: step off after a moment stopped, hop back on as it moves
    idle = spd < 0.4 ? idle + dt : 0;
    const wantOff = idle > 1 ? 1 : 0;
    off = THREE.MathUtils.clamp(off + (wantOff ? dt : -dt * 1.6) / 0.9, 0, 1);
    const s = THREE.MathUtils.smootherstep(off, 0, 1);
    // wheels, crank, chain, bars, lean
    rearWheel.rotation.x += (spd / R) * dt;
    frontWheel.rotation.x += (spd / R) * dt;
    const cadence = Math.min(spd / (R * 2.6), 13) * (1 + boost * 0.5);
    crankA += cadence * dt;
    crank.rotation.x = crankA;
    for (const p of pedals) p.rotation.x = -crankA;
    placeChain((crankA * 0.11) / chainLen);
    const rud = parts.rudder.rotation.y || 0;
    steerA += (THREE.MathUtils.clamp(-rud * 0.9 + yawRate * 0.1, -0.5, 0.5) * (1 - s) - steerA) * Math.min(1, dt * 8);
    steer.rotation.y = steerA;
    const leanTarget = -Math.atan(THREE.MathUtils.clamp((spd * yawRate) / 9.81, -0.7, 0.7)) * (1 - s);
    leanA += (leanTarget - leanA) * Math.min(1, dt * 5);
    lean.rotation.set(0, 0, leanA - body.rotation.z); // stay upright on the ice except for the lean
    lean.position.y = 0.25;                          // tyres on the ice (0.1 over the water), body sits 0.15 under
    glow.material.opacity = 0.55 + 0.15 * Math.sin(time * 3) + boost * 0.3;
    // rider: pedalling pose blended with standing beside the bike
    ride.pelvis.copy(SADDLE).add(V(0, 0.08, 0)).add(V(0, Math.abs(Math.sin(crankA)) * 0.012, 0));
    for (const [i, sx] of [-1, 1].entries()) {
      const a = crankA + (sx < 0 ? 0 : Math.PI);
      ride.feet[i].set(sx * 0.15, BB.y - Math.cos(a) * CRANK + 0.05, BB.z - Math.sin(a) * CRANK - 0.02);
      grip(sx, ride.hands[i]);
    }
    const arc = Math.sin(Math.PI * s);
    pelvis.lerpVectors(ride.pelvis, STAND.pelvis, s).y += arc * 0.12;
    for (let i = 0; i < 2; i++) {
      feet[i].lerpVectors(ride.feet[i], STAND.feet[i], s);
      if (i === 0) feet[i].add(V(0, arc * 0.5, -arc * 0.35)); // the right leg swings back over the saddle
      else feet[i].y += arc * 0.08;
    }
    hands[0].lerpVectors(ride.hands[0], grip(1, new THREE.Vector3()), s); // standing: right hand keeps hold of the near grip
    hands[1].lerpVectors(ride.hands[1], STAND.hand, s);
    rider.pose({
      pelvis, feet, hands, dt, time, speed: spd + boost * 6, seated: s < 0.5,
      pitch: THREE.MathUtils.lerp(0.42 + boost * 0.12, 0.04 + Math.sin(time * 1.6) * 0.015, s),
      roll: THREE.MathUtils.lerp(-leanA * 0.25, 0, s),
      headRoll: -leanA * 0.6 * (1 - s),
      headYaw: THREE.MathUtils.lerp(steerA * 0.6, Math.sin(time * 0.4) * 0.5, s),
    });
    trail.update(dt, time, waves, ship, boost);
  };
}
