import * as THREE from 'three';

/**
 * The skiff's captain: a stylized anime sailor built from primitives - orange cowboy hat with two
 * badges, messy black hair, bare athletic torso, red bead necklace, black shorts with an orange
 * belt and black boots. Origin between the feet, facing +Z, about 1.85 m tall.
 *
 * Returns { group, animate(dt, time, { heel, turn, speed }) }: an idle breathing sway, balancing
 * against the boat's heel (arms out on hard turns) and a forward lean at speed.
 */
export function buildCaptain(m) {
  const group = new THREE.Group();
  group.name = 'captain';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  const cyl = (r0, r1, h, mat, n = 10) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), mat);
  const ball = (r, mat, n = 12) => new THREE.Mesh(new THREE.SphereGeometry(r, n, Math.max(6, n - 4)), mat);

  // legs: boots, bare calves, shorts
  const hips = new THREE.Group();
  hips.position.y = 0.95;
  group.add(hips);
  const legs = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.12, 0, 0);
    hips.add(leg);
    const thigh = cyl(0.11, 0.095, 0.48, m.shorts);
    thigh.position.y = -0.24;
    const calf = cyl(0.075, 0.06, 0.3, m.skin);
    calf.position.y = -0.6;
    const boot = cyl(0.085, 0.09, 0.24, m.boots);
    boot.position.y = -0.83;
    const toe = box(0.15, 0.08, 0.26, m.boots);
    toe.position.set(0, -0.92, 0.06);
    leg.add(thigh, calf, boot, toe);
    legs.push(leg);
  }
  const shortsTop = cyl(0.21, 0.2, 0.18, m.shorts, 14);
  shortsTop.position.y = 0.0;
  const belt = cyl(0.215, 0.215, 0.07, m.belt, 14);
  belt.position.y = 0.09;
  const buckle = box(0.09, 0.07, 0.03, m.badge);
  buckle.position.set(0, 0.09, 0.215);
  const pouch = box(0.08, 0.12, 0.06, m.belt);
  pouch.position.set(0.2, -0.02, 0.04);
  hips.add(shortsTop, belt, buckle, pouch);

  // torso (V-shaped, bare) on a spine pivot so it can lean
  const spine = new THREE.Group();
  spine.position.y = 0.12;
  hips.add(spine);
  const torso = cyl(0.27, 0.19, 0.55, m.skin, 14);
  torso.scale.z = 0.62;
  torso.position.y = 0.28;
  const chest = box(0.36, 0.14, 0.05, m.skin); // pecs
  chest.position.set(0, 0.42, 0.135);
  spine.add(torso, chest);
  // red bead necklace
  for (let i = 0; i < 14; i++) {
    const a = (i / 13) * Math.PI - Math.PI;
    const b = ball(0.028, m.beads, 8);
    b.position.set(Math.cos(a) * 0.15, 0.53 + Math.sin(a) * 0.08, 0.13 + Math.sin(-a) * 0.02);
    spine.add(b);
  }
  // arms (shoulder pivots so they can swing out for balance)
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(sx * 0.31, 0.5, 0);
    spine.add(sh);
    const upper = cyl(0.068, 0.058, 0.32, m.skin);
    upper.position.y = -0.16;
    const fore = cyl(0.056, 0.05, 0.3, m.skin);
    fore.position.y = -0.46;
    const band = cyl(0.062, 0.062, 0.05, m.belt);
    band.position.y = -0.36;
    const hand = ball(0.055, m.skin, 8);
    hand.position.y = -0.64;
    sh.add(upper, fore, band, hand);
    sh.rotation.z = sx * 0.12;
    arms.push(sh);
  }
  // head, hair, hat
  const head = new THREE.Group();
  head.position.y = 0.68;
  spine.add(head);
  const neck = cyl(0.06, 0.07, 0.12, m.skin);
  neck.position.y = -0.04;
  const face = ball(0.13, m.skin, 14);
  face.scale.set(0.9, 1.08, 0.95);
  face.position.y = 0.12;
  head.add(neck, face);
  const hair = ball(0.14, m.hair, 12);
  hair.scale.set(1, 0.8, 1);
  hair.position.set(0, 0.17, -0.02);
  head.add(hair);
  for (let i = 0; i < 9; i++) { // messy locks round the sides and back
    const a = Math.PI * (0.15 + (i / 8) * 1.7);
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 5), m.hair);
    lock.position.set(Math.sin(a) * 0.12, 0.06, Math.cos(a) * -0.11 - 0.01);
    lock.rotation.set(Math.PI + Math.cos(a) * 0.3, 0, Math.sin(a) * 0.35);
    head.add(lock);
  }
  const brim = cyl(0.27, 0.27, 0.025, m.hat, 20);
  brim.scale.z = 0.85;
  brim.position.y = 0.25;
  brim.rotation.x = -0.08;
  const crown = cyl(0.13, 0.15, 0.16, m.hat, 16);
  crown.position.y = 0.34;
  const dent = box(0.03, 0.05, 0.2, m.hatBand);
  dent.position.y = 0.42;
  const band = cyl(0.152, 0.152, 0.04, m.hatBand, 16);
  band.position.y = 0.285;
  head.add(brim, crown, dent, band);
  for (const sx of [-1, 1]) { // the two badges on the front of the hat
    const badge = ball(0.03, m.badge, 8);
    badge.scale.z = 0.5;
    badge.position.set(sx * 0.05, 0.3, 0.14);
    head.add(badge);
  }
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  let balance = 0, armsOut = 0;
  const animate = (dt, time, { heel = 0, turn = 0, speed = 0 } = {}) => {
    const k = 1 - Math.exp(-dt * 4);
    balance += (-heel * 1.6 - (balance) ) * k;                  // lean against the heel
    armsOut += (THREE.MathUtils.clamp(Math.abs(turn) * 2.2, 0, 1) - armsOut) * k;
    const breathe = Math.sin(time * 1.7) * 0.012;
    group.rotation.z = balance;
    spine.rotation.x = THREE.MathUtils.clamp(speed * 0.012, 0, 0.22) + Math.sin(time * 0.9) * 0.02; // lean into the speed
    spine.scale.setScalar(1 + breathe);
    hips.position.y = 0.95 - Math.abs(balance) * 0.12;           // knees bend to balance
    head.rotation.y = Math.sin(time * 0.37) * 0.25;               // looks around
    arms.forEach((a, i) => {
      const sx = i ? 1 : -1;
      a.rotation.z = sx * (0.12 + armsOut * 1.0 + Math.sin(time * 1.3 + i) * 0.04);
      a.rotation.x = -armsOut * 0.2;
    });
    legs.forEach((l, i) => { l.rotation.z = (i ? 1 : -1) * (0.08 + Math.abs(balance) * 0.4); });
  };
  return { group, animate };
}
