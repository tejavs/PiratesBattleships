import * as THREE from 'three';

/**
 * The Frost Cycle's rider: a tall, lean figure built from primitives - grey knit beanie over
 * curly black hair, round yellow-tinted glasses, a long grey-green coat with a thick fur collar
 * over a white V-neck, dark trousers, brown gloves and dark leather boots.
 *
 * It is posed procedurally every frame (no baked clips): pose({ ... }) places the pelvis and tips
 * the torso, then each limb is solved with two-bone IK to its target - feet to the pedals (or the
 * ice when standing), hands to the handlebar grips (or hanging at his side). The coat tails are
 * little springs that stream back with speed and flutter. All positions are in the bike's lean space
 * (the group this rider is added to): +Z forward, +X the rider's left, y = 0 the ice.
 */
export const RIDER = { thigh: 0.48, shin: 0.48, upperArm: 0.32, forearm: 0.31, torso: 0.56, hipW: 0.1, shoulderW: 0.21 };

const DOWN = new THREE.Vector3(0, -1, 0);
const _d = new THREE.Vector3(), _u = new THREE.Vector3(), _p = new THREE.Vector3();

/** Two-bone IK: the middle joint (knee / elbow) for root a reaching target t, bent toward `pole`. */
export function solve(a, t, l1, l2, pole, out) {
  _d.subVectors(t, a);
  const d = THREE.MathUtils.clamp(_d.length(), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  _u.copy(_d).normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  _p.copy(pole).addScaledVector(_u, -pole.dot(_u)).normalize();
  return out.copy(a).addScaledVector(_u, along).addScaledVector(_p, h);
}

/** Point a bone group (its mesh hangs down -Y) from `from` toward `to`. */
export function aim(g, from, to) {
  g.position.copy(from);
  g.quaternion.setFromUnitVectors(DOWN, _d.subVectors(to, from).normalize());
}

export function buildRider(m) {
  const group = new THREE.Group();
  group.name = 'rider';
  const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  const cyl = (r0, r1, h, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);
  const sph = (r, n = 12) => new THREE.SphereGeometry(r, n, Math.max(6, n - 4));

  // ---- pelvis + torso
  const pelvis = new THREE.Group();
  pelvis.name = 'pelvis';
  group.add(pelvis);
  mesh(cyl(0.17, 0.16, 0.2, 14), m.trousers, pelvis, 0, 0.02, 0).scale.z = 0.75;
  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.y = 0.08;
  pelvis.add(torso);
  const shirt = mesh(cyl(0.2, 0.155, RIDER.torso - 0.08, 14), m.shirt, torso, 0, (RIDER.torso - 0.08) / 2, 0);
  shirt.scale.z = 0.66;
  // the coat body: open at the front, so the white V-neck shows
  const coatGeo = new THREE.CylinderGeometry(0.215, 0.18, RIDER.torso - 0.04, 16, 1, true, Math.PI * 0.2, Math.PI * 1.6); // gap centred on +Z (front)
  const coat = mesh(coatGeo, m.coat, torso, 0, (RIDER.torso - 0.04) / 2, 0);
  coat.scale.z = 0.72;
  // V of skin at the neckline
  const vee = mesh(new THREE.ConeGeometry(0.06, 0.16, 3), m.skin, torso, 0, RIDER.torso - 0.12, 0.118);
  vee.rotation.set(0.15, 0, Math.PI);
  vee.scale.z = 0.3;
  // thick fur collar: lumps round the neck, fuller at the back
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const back = 0.5 - 0.5 * Math.cos(a); // 0 front .. 1 back
    if (back < 0.12) continue;
    const r = 0.06 + 0.05 * back + Math.random() * 0.015;
    const lump = mesh(new THREE.IcosahedronGeometry(r, 0), m.fur, torso, Math.sin(a) * 0.17, RIDER.torso - 0.02 + back * 0.05, -Math.cos(a) * 0.13);
    lump.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  }
  // ---- neck + head
  const head = new THREE.Group();
  head.name = 'head';
  head.position.y = RIDER.torso + 0.04;
  torso.add(head);
  mesh(cyl(0.05, 0.055, 0.12), m.skin, head, 0, 0.04, 0);
  const skull = mesh(sph(0.115, 16), m.skin, head, 0, 0.19, 0.01);
  skull.scale.set(0.92, 1.12, 1);
  mesh(new THREE.BoxGeometry(0.03, 0.05, 0.04), m.skin, head, 0, 0.17, 0.115); // nose
  // curly hair bulging out under the beanie at the back and sides
  for (let i = 0; i < 18; i++) {
    const a = Math.PI * 0.35 + (i / 17) * Math.PI * 1.3; // round the back
    const y = 0.15 + (i % 3) * 0.045;
    mesh(sph(0.045 + (i % 2) * 0.012, 8), m.hair, head, Math.sin(a) * 0.115, y, -Math.cos(a) * 0.1 - 0.01);
  }
  // knit beanie: a dome + a folded brim
  const beanie = mesh(new THREE.SphereGeometry(0.128, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), m.beanie, head, 0, 0.215, -0.005);
  beanie.scale.set(1, 1.05, 1.05);
  const brim = mesh(new THREE.TorusGeometry(0.118, 0.03, 8, 20), m.beanie, head, 0, 0.235, -0.005);
  brim.rotation.x = Math.PI / 2 + 0.12;
  // round yellow-tinted glasses
  for (const sx of [-1, 1]) {
    const lens = mesh(new THREE.CircleGeometry(0.038, 16), m.lens, head, sx * 0.048, 0.2, 0.118);
    lens.rotation.y = sx * 0.12;
    const rimR = mesh(new THREE.TorusGeometry(0.038, 0.006, 6, 16), m.rim, head, sx * 0.048, 0.2, 0.119);
    rimR.rotation.y = sx * 0.12;
    const arm = mesh(new THREE.BoxGeometry(0.006, 0.006, 0.11), m.rim, head, sx * 0.1, 0.205, 0.07);
    arm.rotation.y = sx * 0.1;
  }
  mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), m.rim, head, 0, 0.205, 0.12); // bridge

  // ---- coat tails: hinged at the waist, they hang and stream back (springs)
  const tails = [];
  for (const [x, ang, w] of [[-0.13, -0.5, 0.2], [0, 0, 0.26], [0.13, 0.5, 0.2], [-0.19, -1.3, 0.16], [0.19, 1.3, 0.16]]) {
    const hinge = new THREE.Group();
    hinge.position.set(x, 0.06, -Math.cos(ang) * 0.11 * (Math.abs(ang) > 1 ? 0.2 : 1));
    hinge.rotation.y = ang;
    const tg = new THREE.Group(); // swings about its own X
    hinge.add(tg);
    const g = new THREE.PlaneGeometry(w, 0.82);
    g.translate(0, -0.41, 0);
    mesh(g, m.coat, tg);
    pelvis.add(hinge);
    tails.push({ g: tg, a: 0.2, v: 0, side: Math.abs(ang) > 1 });
  }

  // ---- limbs (each a group whose mesh hangs down -Y, aimed every frame)
  const bone = (len, r0, r1, mat, extra) => {
    const g = new THREE.Group();
    mesh(cyl(r0, r1, len), mat, g, 0, -len / 2, 0);
    extra?.(g);
    group.add(g);
    return g;
  };
  const legs = [-1, 1].map((sx) => ({
    sx,
    thigh: bone(RIDER.thigh, 0.085, 0.07, m.trousers),
    shin: bone(RIDER.shin, 0.065, 0.055, m.trousers, (g) => {
      mesh(cyl(0.068, 0.072, 0.26), m.boots, g, 0, -RIDER.shin + 0.13, 0); // boot shaft
    }),
    foot: (() => {
      const f = new THREE.Group();
      mesh(new THREE.BoxGeometry(0.1, 0.07, 0.26), m.boots, f, 0, -0.035, 0.06);
      group.add(f);
      return f;
    })(),
    knee: new THREE.Vector3(),
  }));
  const arms = [-1, 1].map((sx) => ({
    sx,
    upper: bone(RIDER.upperArm, 0.06, 0.055, m.coat),
    fore: bone(RIDER.forearm, 0.055, 0.05, m.coat, (g) => {
      const glove = mesh(new THREE.BoxGeometry(0.07, 0.1, 0.05), m.gloves, g, 0, -RIDER.forearm - 0.04, 0);
      glove.scale.set(1, 1, 1.1);
      mesh(cyl(0.058, 0.058, 0.05), m.coat, g, 0, -RIDER.forearm + 0.04, 0); // cuff
    }),
    elbow: new THREE.Vector3(),
  }));

  // ---- posing
  const hip = new THREE.Vector3(), shoulder = new THREE.Vector3(), ankle = new THREE.Vector3(), hand = new THREE.Vector3();
  const euler = new THREE.Euler();
  const legPole = new THREE.Vector3(0, 0.1, 1);
  const armPole = new THREE.Vector3();
  /**
   * p: { pelvis: V3, pitch, roll, headYaw, headRoll, feet: [V3 right, V3 left], hands: [V3 right, V3 left],
   *      speed (m/s, for the coat), time, dt }
   */
  const pose = (p) => {
    pelvis.position.copy(p.pelvis);
    torso.rotation.set(p.pitch, 0, p.roll);
    head.rotation.set(-p.pitch * 0.6, p.headYaw ?? 0, p.headRoll ?? 0);
    euler.set(p.pitch, 0, p.roll);
    for (const [i, leg] of legs.entries()) {
      hip.set(leg.sx * RIDER.hipW, 0, 0).add(p.pelvis);
      ankle.copy(p.feet[i]);
      legPole.set(leg.sx * 0.15, 0.1, 1);
      solve(hip, ankle, RIDER.thigh, RIDER.shin, legPole, leg.knee);
      aim(leg.thigh, hip, leg.knee);
      aim(leg.shin, leg.knee, ankle);
      leg.foot.position.copy(ankle);
      leg.foot.rotation.set(0, 0, 0);
    }
    for (const [i, arm] of arms.entries()) {
      shoulder.set(arm.sx * RIDER.shoulderW, RIDER.torso - 0.06 + 0.08, 0).applyEuler(euler).add(p.pelvis);
      hand.copy(p.hands[i]);
      armPole.set(arm.sx * 0.8, -0.6, -0.3);
      solve(shoulder, hand, RIDER.upperArm, RIDER.forearm, armPole, arm.elbow);
      aim(arm.upper, shoulder, arm.elbow);
      aim(arm.fore, arm.elbow, hand);
    }
    // coat tails: springs toward a hang angle that streams back with speed, plus flutter
    const dt = Math.min(p.dt ?? 0.016, 0.05);
    const wind = Math.min(1.25, (p.speed ?? 0) * 0.075);
    for (const [k, t] of tails.entries()) {
      const target = (p.seated ? 0.55 : 0.05) + wind * (t.side ? 0.6 : 1) - p.pitch * 0.5
        + Math.sin((p.time ?? 0) * (7 + k) + k * 1.7) * 0.08 * (0.3 + wind);
      t.v += (target - t.a) * 60 * dt - t.v * 7 * dt;
      t.a += t.v * dt;
      t.g.rotation.x = t.a;
    }
  };

  return { group, pose };
}
