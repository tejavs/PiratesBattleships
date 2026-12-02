import * as THREE from 'three';
import { RIDER, solve, aim } from '../frost/rider.js';

/**
 * The Smoke Trike's rider (an original design): a big, broad-shouldered veteran with grey hair
 * slicked straight back, grey stubble and a scowl; a heavy white canvas jacket with navy trim
 * stripes and a thick dark green fur collar, worn open over a charcoal vest; dark navy trousers,
 * black gloves and boots.
 *
 * Same procedural rig as the Frost Cycle's rider (two-bone IK from frost/rider.js): pose() puts the
 * pelvis on the saddle, the feet on the pegs and the hands on the high bars. The jacket's hem
 * flaps in the wind. Positions are in the trike's body space (+Z forward, +X the rider's left).
 */
export function buildTrikeRider(m) {
  const group = new THREE.Group();
  group.name = 'trike_rider';
  const S = 1.06; // a bigger man than the cyclist
  const L = { ...RIDER, thigh: RIDER.thigh * S, shin: RIDER.shin * S, upperArm: RIDER.upperArm * S, forearm: RIDER.forearm * S, torso: RIDER.torso * S, shoulderW: 0.25, hipW: 0.12 };
  const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  const cyl = (r0, r1, h, n = 12) => new THREE.CylinderGeometry(r0, r1, h, n);
  const sph = (r, n = 14) => new THREE.SphereGeometry(r, n, Math.max(6, n - 4));

  const pelvis = new THREE.Group();
  group.add(pelvis);
  mesh(cyl(0.19, 0.18, 0.22, 14), m.trousers, pelvis, 0, 0.02, 0).scale.z = 0.75;
  mesh(cyl(0.19, 0.19, 0.05, 14), m.trim, pelvis, 0, 0.12, 0).scale.z = 0.76; // belt
  const torso = new THREE.Group();
  torso.position.y = 0.1;
  pelvis.add(torso);
  const T = L.torso;
  mesh(cyl(0.24, 0.18, T - 0.06, 16), m.tank, torso, 0, (T - 0.06) / 2, 0).scale.z = 0.66; // vest
  // jacket: open at the front, broad in the shoulders
  const jacket = mesh(new THREE.CylinderGeometry(0.27, 0.215, T, 18, 1, true, Math.PI * 0.16, Math.PI * 1.68), m.jacket, torso, 0, T / 2, 0);
  jacket.scale.z = 0.72;
  for (const sx of [-1, 1]) { // navy trim stripes down the front edges and over the shoulders
    const strip = mesh(new THREE.BoxGeometry(0.035, T * 0.95, 0.012), m.trim, torso, sx * 0.105, T / 2, 0.175);
    strip.rotation.y = sx * 0.35;
    mesh(new THREE.BoxGeometry(0.04, 0.012, 0.2), m.trim, torso, sx * 0.2, T - 0.005, 0);
  }
  // fur collar: a thick ring of lumps that turns down over the shoulders
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const back = 0.5 - 0.5 * Math.cos(a);
    if (back < 0.1) continue;
    const r = 0.07 + 0.05 * back + Math.random() * 0.02;
    const lump = mesh(new THREE.IcosahedronGeometry(r, 1), m.fur, torso, Math.sin(a) * 0.2, T - 0.03 + back * 0.05, -Math.cos(a) * 0.15);
    lump.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  }
  // fur down the lapels
  for (const sx of [-1, 1]) for (let j = 0; j < 4; j++) mesh(new THREE.IcosahedronGeometry(0.05, 0), m.fur, torso, sx * (0.13 - j * 0.012), T - 0.1 - j * 0.09, 0.17);
  // head: square jaw, stubble, grey hair slicked straight back
  const head = new THREE.Group();
  head.position.y = T + 0.04;
  torso.add(head);
  mesh(cyl(0.065, 0.07, 0.12), m.skin, head, 0, 0.04, 0);
  const skull = mesh(sph(0.12, 16), m.skin, head, 0, 0.2, 0.01);
  skull.scale.set(0.95, 1.1, 1);
  const jaw = mesh(new THREE.BoxGeometry(0.17, 0.09, 0.15), m.stubble, head, 0, 0.13, 0.035); // stubbled jaw
  jaw.scale.set(1, 1, 1);
  mesh(new THREE.BoxGeometry(0.15, 0.03, 0.04), m.skin, head, 0, 0.165, 0.1);               // upper lip / cheeks
  mesh(new THREE.BoxGeometry(0.032, 0.055, 0.045), m.skin, head, 0, 0.2, 0.125);           // nose
  const brow = mesh(new THREE.BoxGeometry(0.17, 0.022, 0.03), m.stubble, head, 0, 0.245, 0.112); // heavy scowling brow
  brow.rotation.x = 0.2;
  const hair = mesh(sph(0.125, 16), m.hair, head, 0, 0.255, -0.03);
  hair.scale.set(1, 0.72, 1.22);                                                              // slicked straight back
  for (let i = 0; i < 5; i++) {                                                               // swept-back ridges
    const ridge = mesh(new THREE.CapsuleGeometry(0.018, 0.2, 3, 6), m.hair, head, (i - 2) * 0.042, 0.33 - Math.abs(i - 2) * 0.012, -0.03);
    ridge.rotation.x = Math.PI / 2 - 0.3;
  }

  // jacket hem: short flaps that blow back in the wind
  const flaps = [];
  for (const [x, ang] of [[-0.15, -0.6], [0, 0], [0.15, 0.6]]) {
    const hinge = new THREE.Group();
    hinge.position.set(x, 0.08, -0.14);
    hinge.rotation.y = ang;
    const fg = new THREE.Group();
    hinge.add(fg);
    const g = new THREE.PlaneGeometry(0.24, 0.26);
    g.translate(0, -0.13, 0);
    mesh(g, m.jacket, fg);
    pelvis.add(hinge);
    flaps.push({ g: fg, a: 0.3, v: 0 });
  }

  const bone = (len, r0, r1, mat, extra) => {
    const g = new THREE.Group();
    mesh(cyl(r0, r1, len), mat, g, 0, -len / 2, 0);
    extra?.(g);
    group.add(g);
    return g;
  };
  const legs = [-1, 1].map((sx) => ({
    sx,
    thigh: bone(L.thigh, 0.095, 0.08, m.trousers),
    shin: bone(L.shin, 0.075, 0.062, m.trousers, (g) => mesh(cyl(0.075, 0.08, 0.24), m.boots, g, 0, -L.shin + 0.12, 0)),
    foot: (() => { const f = new THREE.Group(); mesh(new THREE.BoxGeometry(0.11, 0.08, 0.28), m.boots, f, 0, -0.04, 0.06); group.add(f); return f; })(),
    knee: new THREE.Vector3(),
  }));
  const arms = [-1, 1].map((sx) => ({
    sx,
    upper: bone(L.upperArm, 0.075, 0.068, m.jacket),
    fore: bone(L.forearm, 0.068, 0.06, m.jacket, (g) => {
      mesh(cyl(0.072, 0.072, 0.07), m.fur, g, 0, -L.forearm + 0.05, 0); // fur cuff
      mesh(new THREE.BoxGeometry(0.085, 0.11, 0.06), m.gloves, g, 0, -L.forearm - 0.045, 0);
    }),
    elbow: new THREE.Vector3(),
  }));

  const hip = new THREE.Vector3(), shoulder = new THREE.Vector3(), euler = new THREE.Euler();
  const legPole = new THREE.Vector3(), armPole = new THREE.Vector3();
  const pose = (p) => {
    pelvis.position.copy(p.pelvis);
    torso.rotation.set(p.pitch, 0, p.roll);
    head.rotation.set(-p.pitch * 0.7, p.headYaw ?? 0, p.headRoll ?? 0);
    euler.set(p.pitch, 0, p.roll);
    for (const [i, leg] of legs.entries()) {
      hip.set(leg.sx * L.hipW, 0, 0).add(p.pelvis);
      legPole.set(leg.sx * 0.35, 0.1, 1);
      solve(hip, p.feet[i], L.thigh, L.shin, legPole, leg.knee);
      aim(leg.thigh, hip, leg.knee);
      aim(leg.shin, leg.knee, p.feet[i]);
      leg.foot.position.copy(p.feet[i]);
    }
    for (const [i, arm] of arms.entries()) {
      shoulder.set(arm.sx * L.shoulderW, 0.1 + T - 0.06, 0).applyEuler(euler).add(p.pelvis);
      armPole.set(arm.sx * 0.9, -0.5, -0.4);
      solve(shoulder, p.hands[i], L.upperArm, L.forearm, armPole, arm.elbow);
      aim(arm.upper, shoulder, arm.elbow);
      aim(arm.fore, arm.elbow, p.hands[i]);
    }
    const dt = Math.min(p.dt ?? 0.016, 0.05);
    const wind = Math.min(1.3, (p.speed ?? 0) * 0.08);
    for (const [k, f] of flaps.entries()) {
      const target = 0.35 + wind - p.pitch * 0.4 + Math.sin((p.time ?? 0) * (9 + k) + k) * 0.1 * (0.2 + wind);
      f.v += (target - f.a) * 70 * dt - f.v * 8 * dt;
      f.a += f.v * dt;
      f.g.rotation.x = f.a;
    }
  };
  return { group, pose };
}
