import * as THREE from 'three';
import { RIDER, solve, aim } from '../frost/rider.js';

/**
 * The Driftwood Dinghy's rower (an original design): a wiry young deckhand with short, messy dark
 * hair under a wide straw sun hat with a navy band, a white-and-navy striped knit shirt with short
 * sleeves, an orange neckerchief, khaki canvas trousers rolled to the calf, bare shins and sandals.
 *
 * Same procedural rig as the other racers (two-bone IK from frost/rider.js). pose() sits him on the
 * thwart, plants his feet on the floorboards and puts his hands on the oar handles wherever the
 * stroke has them. Positions are in the boat's space (+Z forward, +X his left).
 */
export function buildRower(m) {
  const group = new THREE.Group();
  group.name = 'dinghy_rower';
  const L = { ...RIDER, thigh: 0.44, shin: 0.45, upperArm: 0.3, forearm: 0.29, torso: 0.52, hipW: 0.1, shoulderW: 0.2 };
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
  mesh(cyl(0.16, 0.15, 0.2, 14), m.trousers, pelvis, 0, 0.02, 0).scale.z = 0.75;
  const torso = new THREE.Group();
  torso.position.y = 0.1;
  pelvis.add(torso);
  const T = L.torso;
  mesh(cyl(0.2, 0.15, T, 16), m.shirt, torso, 0, T / 2, 0).scale.z = 0.66;
  // neckerchief: a knotted roll round the neck with a triangle hanging at the front
  const knot = mesh(new THREE.TorusGeometry(0.075, 0.025, 6, 14), m.scarf, torso, 0, T + 0.01, 0);
  knot.rotation.x = Math.PI / 2;
  const tri = mesh(new THREE.ConeGeometry(0.06, 0.12, 3), m.scarf, torso, 0, T - 0.06, 0.08);
  tri.rotation.x = Math.PI;
  tri.scale.z = 0.3;
  // head: young face, short messy hair, wide straw hat
  const head = new THREE.Group();
  head.position.y = T + 0.02;
  torso.add(head);
  mesh(cyl(0.05, 0.055, 0.1), m.skin, head, 0, 0.04, 0);
  mesh(sph(0.11, 16), m.skin, head, 0, 0.18, 0.01).scale.set(0.92, 1.08, 0.98);
  mesh(new THREE.BoxGeometry(0.025, 0.04, 0.035), m.skin, head, 0, 0.17, 0.11);     // nose
  for (const sx of [-1, 1]) mesh(sph(0.014, 6), m.eyes, head, sx * 0.04, 0.2, 0.1);  // eyes
  const grin = mesh(new THREE.TorusGeometry(0.035, 0.006, 4, 10, Math.PI), m.eyes, head, 0, 0.135, 0.103);
  grin.rotation.z = Math.PI;                                                           // a wide grin
  mesh(sph(0.115, 14), m.hair, head, 0, 0.22, -0.015).scale.set(1, 0.75, 1.05);
  for (let i = 0; i < 9; i++) {                                                        // messy tufts under the brim
    const a = (i / 9) * Math.PI * 1.6 + Math.PI * 0.7;
    const tuft = mesh(new THREE.ConeGeometry(0.03, 0.09, 5), m.hair, head, Math.sin(a) * 0.105, 0.2, Math.cos(a) * 0.105);
    tuft.rotation.set(Math.cos(a) * 1.3, 0, -Math.sin(a) * 1.3);
  }
  const hat = new THREE.Group();
  hat.position.set(0, 0.27, -0.005);
  hat.rotation.x = -0.12;
  head.add(hat);
  mesh(cyl(0.3, 0.3, 0.012, 28), m.straw, hat, 0, 0, 0);                              // brim
  const crown = mesh(new THREE.SphereGeometry(0.13, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.straw, hat, 0, 0.0, 0);
  crown.scale.y = 0.9;
  mesh(cyl(0.132, 0.132, 0.035, 20, 1), m.band, hat, 0, 0.02, 0);                    // navy band

  const bone = (len, r0, r1, mat, extra) => {
    const g = new THREE.Group();
    mesh(cyl(r0, r1, len), mat, g, 0, -len / 2, 0);
    extra?.(g);
    group.add(g);
    return g;
  };
  const legs = [-1, 1].map((sx) => ({
    sx,
    thigh: bone(L.thigh, 0.08, 0.068, m.trousers),
    shin: bone(L.shin, 0.055, 0.045, m.skin, (g) => mesh(cyl(0.072, 0.072, 0.08), m.trousers, g, 0, -0.06, 0)), // rolled cuff
    foot: (() => {
      const f = new THREE.Group();
      mesh(new THREE.BoxGeometry(0.08, 0.04, 0.22), m.skin, f, 0, -0.02, 0.06);
      mesh(new THREE.BoxGeometry(0.09, 0.015, 0.24), m.sandals, f, 0, -0.045, 0.06);
      group.add(f);
      return f;
    })(),
    knee: new THREE.Vector3(),
  }));
  const arms = [-1, 1].map((sx) => ({
    sx,
    upper: bone(L.upperArm, 0.058, 0.05, m.skin, (g) => mesh(cyl(0.072, 0.068, 0.14), m.shirt, g, 0, -0.06, 0)), // short sleeve
    fore: bone(L.forearm, 0.048, 0.04, m.skin, (g) => mesh(new THREE.BoxGeometry(0.06, 0.09, 0.05), m.skin, g, 0, -L.forearm - 0.03, 0)),
    elbow: new THREE.Vector3(),
  }));

  const hip = new THREE.Vector3(), shoulder = new THREE.Vector3(), euler = new THREE.Euler();
  const legPole = new THREE.Vector3(), armPole = new THREE.Vector3();
  const pose = (p) => {
    pelvis.position.copy(p.pelvis);
    torso.rotation.set(p.pitch, p.twist ?? 0, p.roll ?? 0);
    head.rotation.set(-p.pitch * 0.8, p.headYaw ?? 0, 0);
    hat.rotation.z = Math.sin((p.time ?? 0) * 7) * 0.02 * Math.min(1, (p.speed ?? 0) * 0.1);
    euler.set(p.pitch, p.twist ?? 0, p.roll ?? 0);
    for (const [i, leg] of legs.entries()) {
      hip.set(leg.sx * L.hipW, 0, 0).add(p.pelvis);
      legPole.set(leg.sx * 0.3, 0.3, 1);
      solve(hip, p.feet[i], L.thigh, L.shin, legPole, leg.knee);
      aim(leg.thigh, hip, leg.knee);
      aim(leg.shin, leg.knee, p.feet[i]);
      leg.foot.position.copy(p.feet[i]);
    }
    for (const [i, arm] of arms.entries()) {
      shoulder.set(arm.sx * L.shoulderW, T - 0.05, 0).applyEuler(euler).add(torso.position).add(p.pelvis);
      armPole.set(arm.sx * 0.8, -0.6, -0.5);
      solve(shoulder, p.hands[i], L.upperArm, L.forearm, armPole, arm.elbow);
      aim(arm.upper, shoulder, arm.elbow);
      aim(arm.fore, arm.elbow, p.hands[i]);
    }
  };
  return { group, pose, reach: L.upperArm + L.forearm };
}
