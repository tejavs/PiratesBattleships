import * as THREE from 'three';
import { RIDER, solve, aim } from '../frost/rider.js';

/**
 * The Coffin Boat's rider (an original design): a tall, lean duelist with long silver hair tied
 * back in a tail, clean-shaven, in a charcoal long coat lined with burgundy velvet (turned-back
 * velvet cuffs and a high collar), a pale shirt, black leather gloves and riding boots, and a huge
 * curved black sword slung on his back (makeSword) that he draws and swings for Phantom Slash. He lounges on the throne, leaning back, hands resting on his knees,
 * his gaze sweeping the sea.
 *
 * Same procedural rig as the other racers (two-bone IK from frost/rider.js). Positions are in the
 * boat's space (+Z forward, +X his left).
 */
export function buildRaftRider(m) {
  const group = new THREE.Group();
  group.name = 'raft_rider';
  const L = { ...RIDER, thigh: 0.5, shin: 0.5, upperArm: 0.33, forearm: 0.32, torso: 0.58, hipW: 0.1, shoulderW: 0.21 };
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
  mesh(cyl(0.16, 0.15, 0.2, 14), m.leather, pelvis, 0, 0.02, 0).scale.z = 0.75;
  const torso = new THREE.Group();
  torso.position.y = 0.1;
  pelvis.add(torso);
  const T = L.torso;
  mesh(cyl(0.18, 0.14, T, 16), m.shirt, torso, 0, T / 2, 0).scale.z = 0.66;
  // long coat, open at the front, burgundy velvet inside; a high collar
  const coat = mesh(new THREE.CylinderGeometry(0.21, 0.19, T, 18, 1, true, Math.PI * 0.18, Math.PI * 1.64), m.coat, torso, 0, T / 2, 0);
  coat.scale.z = 0.72;
  const lining = mesh(new THREE.CylinderGeometry(0.2, 0.18, T * 0.98, 18, 1, true, Math.PI * 0.18, Math.PI * 1.64), m.lining, torso, 0, T / 2, 0);
  lining.scale.z = 0.7;
  const collar = mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.16, 16, 1, true, Math.PI * 0.3, Math.PI * 1.4), m.lining, torso, 0, T + 0.05, -0.01);
  collar.scale.z = 0.9;
  // coat skirts falling over the throne seat to either side
  for (const sx of [-1, 1]) {
    const skirt = mesh(new THREE.PlaneGeometry(0.2, 0.55).translate(0, -0.27, 0), m.coat, pelvis, sx * 0.2, 0.1, -0.05);
    skirt.rotation.set(0.2, sx * 0.3, sx * 0.15);
  }
  // the great sword, slung on his back: the hilt stands up behind his head
  const backSword = makeSword(m);
  backSword.position.set(-0.1, T + 0.32, -0.19);
  backSword.rotation.set(0.12, 0, Math.PI + 0.18);
  torso.add(backSword);
  // the same sword in his hand while he swings it (hidden otherwise)
  const handSword = makeSword(m);
  handSword.visible = false;
  group.add(handSword);
  // head: long face, clean-shaven, silver hair swept back into a tail
  const head = new THREE.Group();
  head.position.y = T + 0.03;
  torso.add(head);
  mesh(cyl(0.05, 0.055, 0.1), m.skin, head, 0, 0.04, 0);
  mesh(sph(0.105, 16), m.skin, head, 0, 0.19, 0.01).scale.set(0.88, 1.15, 0.98);
  mesh(new THREE.BoxGeometry(0.022, 0.045, 0.03), m.skin, head, 0, 0.18, 0.105);
  for (const sx of [-1, 1]) mesh(sph(0.012, 6), m.eyes, head, sx * 0.037, 0.21, 0.094);
  mesh(new THREE.BoxGeometry(0.15, 0.012, 0.02), m.hair, head, 0, 0.235, 0.098).rotation.z = 0; // brows
  mesh(sph(0.112, 14), m.hair, head, 0, 0.235, -0.02).scale.set(1, 0.78, 1.08);
  const tail = mesh(new THREE.CapsuleGeometry(0.035, 0.32, 4, 8), m.hair, head, 0, 0.08, -0.13);
  tail.rotation.x = 0.25;

  const bone = (len, r0, r1, mat, extra) => {
    const g = new THREE.Group();
    mesh(cyl(r0, r1, len), mat, g, 0, -len / 2, 0);
    extra?.(g);
    group.add(g);
    return g;
  };
  const legs = [-1, 1].map((sx) => ({
    sx,
    thigh: bone(L.thigh, 0.08, 0.066, m.leather),
    shin: bone(L.shin, 0.06, 0.052, m.leather, (g) => mesh(cyl(0.075, 0.07, 0.3), m.leather, g, 0, -L.shin + 0.2, 0)), // tall boots
    foot: (() => { const f = new THREE.Group(); mesh(new THREE.BoxGeometry(0.1, 0.07, 0.27), m.leather, f, 0, -0.035, 0.06); group.add(f); return f; })(),
    knee: new THREE.Vector3(),
  }));
  const arms = [-1, 1].map((sx) => ({
    sx,
    upper: bone(L.upperArm, 0.06, 0.055, m.coat),
    fore: bone(L.forearm, 0.055, 0.048, m.coat, (g) => {
      mesh(cyl(0.07, 0.065, 0.1), m.lining, g, 0, -L.forearm + 0.06, 0); // velvet cuff
      mesh(new THREE.BoxGeometry(0.07, 0.1, 0.05), m.leather, g, 0, -L.forearm - 0.04, 0);
    }),
    elbow: new THREE.Vector3(),
  }));

  const hip = new THREE.Vector3(), shoulder = new THREE.Vector3(), euler = new THREE.Euler();
  const legPole = new THREE.Vector3(), armPole = new THREE.Vector3();
  const rShoulder = new THREE.Vector3(), dir = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const pose = (p) => {
    pelvis.position.copy(p.pelvis);
    torso.rotation.set(p.pitch, 0, p.roll ?? 0);
    head.rotation.set(-p.pitch * 0.8, p.headYaw ?? 0, 0);
    euler.set(p.pitch, 0, p.roll ?? 0);
    for (const [i, leg] of legs.entries()) {
      hip.set(leg.sx * L.hipW, 0, 0).add(p.pelvis);
      legPole.set(leg.sx * 0.25, 0.4, 1);
      solve(hip, p.feet[i], L.thigh, L.shin, legPole, leg.knee);
      aim(leg.thigh, hip, leg.knee);
      aim(leg.shin, leg.knee, p.feet[i]);
      leg.foot.position.copy(p.feet[i]);
    }
    for (const [i, arm] of arms.entries()) {
      shoulder.set(arm.sx * L.shoulderW, T - 0.05, 0).applyEuler(euler).add(torso.position).add(p.pelvis);
      armPole.set(arm.sx * 0.8, -0.4, -0.6);
      solve(shoulder, p.hands[i], L.upperArm, L.forearm, armPole, arm.elbow);
      aim(arm.upper, shoulder, arm.elbow);
      aim(arm.fore, arm.elbow, p.hands[i]);
      if (i === 0) rShoulder.copy(shoulder);
    }
    // sword: drawn from his back for the swing, then sheathed again
    const drawn = p.sword != null && p.sword > 0.12 && p.sword < 0.95;
    backSword.visible = !drawn;
    handSword.visible = drawn;
    if (drawn) {
      handSword.position.copy(p.hands[0]);
      dir.subVectors(p.hands[0], rShoulder).normalize();
      handSword.quaternion.setFromUnitVectors(UP, dir);
    }
  };
  return { group, pose, handSword, knees: legs.map((l) => l.knee) };
}

/**
 * A huge two-handed sword: a long, black, gently curved blade that widens toward its tip, a gold
 * fuller inlay, a broad gold crossguard with flared ends set with blue stones, a white-wrapped
 * grip and a blue pommel stone. Hilt at the origin, blade along +Y.
 */
export function makeSword(m, S = 1.15) {
  const g = new THREE.Group();
  g.name = 'great_sword';
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  const sh = new THREE.Shape();
  sh.moveTo(-0.045, 0.02);
  sh.quadraticCurveTo(-0.05, 0.95, -0.22, 1.47);   // the spine curving back
  sh.lineTo(-0.27, 1.53);                          // the tip
  sh.quadraticCurveTo(0.1, 1.2, 0.055, 0.02);      // the cutting edge, wide near the tip
  sh.lineTo(-0.045, 0.02);
  const blade = new THREE.ExtrudeGeometry(sh, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 1, curveSegments: 16 });
  blade.translate(0, 0, -0.008);
  add(blade, m.blade);
  add(new THREE.BoxGeometry(0.028, 0.42, 0.032), m.gold, -0.005, 0.26, 0);              // fuller inlay
  add(new THREE.BoxGeometry(0.44, 0.055, 0.06), m.gold, 0, 0, 0);                      // crossguard
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.05, 0.16, 0.065), m.gold, sx * 0.22, 0, 0); // flared T ends
  for (const x of [-0.13, 0, 0.13]) for (const z of [-0.034, 0.034]) add(new THREE.SphereGeometry(0.018, 8, 6), m.gem, x, 0, z);
  add(new THREE.CylinderGeometry(0.024, 0.026, 0.32, 10), m.grip, 0, -0.19, 0);         // wrapped grip
  for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.026, 0.005, 4, 10), m.grip, 0, -0.06 - i * 0.065, 0).rotation.x = Math.PI / 2;
  add(new THREE.SphereGeometry(0.042, 12, 8), m.gem, 0, -0.38, 0);                     // pommel stone
  g.scale.setScalar(S);
  return g;
}
