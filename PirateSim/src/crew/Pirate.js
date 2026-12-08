import * as THREE from 'three';

/**
 * The free-roam pirate: an original deckhand-captain built from primitives. Long dark hair under
 * a knotted green bandana with a gold hem, short beard, gold hoop earring, loose cream shirt with
 * billowing sleeves, an open oxblood waistcoat, a wide mustard sash striped in navy under a
 * leather belt with a brass buckle, slate trousers and tall turned-down brown boots.
 *
 * Origin between the feet, facing +Z, about 1.8 m tall.
 * pose: 'helm' (both hands on the wheel) | 'idle' | 'walk' | 'sit' (seated) | 'ride' (seated, arms up).
 * animate(dt, time, { heel, turn, speed })
 */
let shared = null;
function mats() {
  if (shared) return shared;
  const m = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
  shared = {
    skin: m(0xc99572, { roughness: 0.7 }), hair: m(0x231a14, { roughness: 1 }), bandana: m(0x2f6b4f),
    hem: m(0xd8b046, { metalness: 0.6, roughness: 0.35 }), shirt: m(0xeee2c6, { roughness: 1 }),
    vest: m(0x5a1f24), sash: m(0xd6a43a, { roughness: 1 }), stripe: m(0x24305e, { roughness: 1 }),
    belt: m(0x4a2c18, { roughness: 0.6 }), brass: m(0xc9a040, { metalness: 0.8, roughness: 0.3 }),
    pants: m(0x4b5260), boot: m(0x6b4a2e, { roughness: 0.9 }), dark: m(0x15100c),
  };
  return shared;
}

export class Pirate extends THREE.Group {
  constructor() {
    super();
    this.name = 'pirate';
    const M = mats();
    const cyl = (r0, r1, h, mat, n = 10) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), mat);
    const ball = (r, mat, n = 12) => new THREE.Mesh(new THREE.SphereGeometry(r, n, Math.max(6, n - 4)), mat);
    const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
    this.pose = 'helm';
    this.walkPhase = 0;

    // ---- legs: tall cuffed boots, slate trousers
    const hips = at(new THREE.Group(), 0, 0.95, 0);
    this.add(hips);
    this.hips = hips;
    this.legs = [];
    for (const sx of [-1, 1]) {
      const leg = at(new THREE.Group(), sx * 0.12, 0, 0);
      hips.add(leg);
      leg.add(at(cyl(0.12, 0.1, 0.5, M.pants), 0, -0.25, 0));
      const knee = at(new THREE.Group(), 0, -0.48, 0);
      leg.add(knee);
      knee.add(at(cyl(0.085, 0.08, 0.36, M.boot), 0, -0.2, 0));
      knee.add(at(cyl(0.13, 0.11, 0.12, M.boot, 12), 0, 0.02, 0)); // turned-down cuff
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.28), M.boot);
      knee.add(at(foot, 0, -0.43, 0.06));
      this.legs.push({ leg, knee });
    }

    // ---- torso: loose shirt, open waistcoat, sash + belt
    const torso = at(new THREE.Group(), 0, 0.98, 0);
    this.add(torso);
    this.torso = torso;
    torso.add(at(cyl(0.2, 0.19, 0.5, M.shirt, 14), 0, 0.3, 0));
    const shoulders = ball(0.22, M.shirt, 14); shoulders.scale.set(1.25, 0.45, 0.85); torso.add(at(shoulders, 0, 0.52, 0));
    const chest = ball(0.07, M.skin, 8); chest.scale.set(1, 1.6, 0.4); torso.add(at(chest, 0, 0.48, 0.18)); // open collar
    for (const sx of [-1, 1]) { // waistcoat panels, open at the front
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.5, 0.04), M.vest);
      panel.position.set(sx * 0.11, 0.3, 0.17); panel.rotation.y = sx * 0.35;
      torso.add(panel);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.04), M.vest);
      back.position.set(sx * 0.1, 0.3, -0.18); torso.add(back);
    }
    torso.add(at(cyl(0.215, 0.215, 0.13, M.sash, 14), 0, 0.04, 0));
    for (const y of [0.0, 0.07]) torso.add(at(cyl(0.218, 0.218, 0.012, M.stripe, 14), 0, y, 0));
    torso.add(at(cyl(0.222, 0.222, 0.05, M.belt, 14), 0, 0.12, 0));
    torso.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.02), M.brass), 0.04, 0.12, 0.225));
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.02), M.sash); // sash end hanging at the hip
    tail.position.set(0.2, -0.22, 0.1); tail.rotation.z = 0.12; torso.add(tail);
    this.sashTail = tail;

    // ---- head: bandana, long hair, beard, earring
    const head = at(new THREE.Group(), 0, 0.72, 0);
    torso.add(head);
    this.head = head;
    head.add(at(cyl(0.05, 0.06, 0.1, M.skin), 0, -0.06, 0));
    head.add(at(ball(0.12, M.skin), 0, 0.08, 0.01));
    const beard = ball(0.07, M.hair, 8); beard.scale.set(1.1, 0.8, 0.6); head.add(at(beard, 0, -0.01, 0.09));
    for (const sx of [-1, 1]) {
      head.add(at(ball(0.018, M.dark, 6), sx * 0.045, 0.1, 0.11)); // eyes
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.01), M.hair); head.add(at(brow, sx * 0.045, 0.135, 0.115));
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 12), M.hem); head.add(at(ring, 0.12, 0.03, 0.01));
    const band = ball(0.128, M.bandana); band.scale.set(1, 0.6, 1); head.add(at(band, 0, 0.14, -0.005));
    head.add(at(cyl(0.128, 0.128, 0.02, M.hem, 16), 0, 0.12, 0));
    const knot = ball(0.04, M.bandana, 8); head.add(at(knot, 0, 0.13, -0.13));
    this.bandTails = [];
    for (const sx of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.01), M.bandana);
      t.geometry.translate(0, -0.11, 0);
      head.add(at(t, sx * 0.03, 0.13, -0.15)); t.rotation.z = sx * 0.2;
      this.bandTails.push(t);
    }
    this.locks = [];
    for (let i = 0; i < 11; i++) { // long hair falling to the shoulders
      const a = Math.PI * 0.55 + (i / 10) * Math.PI * 0.9;
      const lock = cyl(0.025, 0.015, 0.34, M.hair, 6);
      lock.geometry.translate(0, -0.17, 0);
      lock.position.set(Math.cos(a) * 0.12, 0.1, -Math.abs(Math.sin(a)) * 0.1 - 0.02);
      lock.rotation.x = 0.12; lock.rotation.z = Math.cos(a) * 0.15;
      head.add(lock);
      this.locks.push(lock);
    }

    // ---- arms: billowing sleeves, cuffs, hands
    this.arms = [];
    for (const sx of [-1, 1]) {
      const sh = at(new THREE.Group(), sx * 0.27, 0.53, 0);
      torso.add(sh);
      const upper = cyl(0.085, 0.1, 0.3, M.shirt);
      sh.add(at(upper, 0, -0.15, 0));
      const elbow = at(new THREE.Group(), 0, -0.3, 0);
      sh.add(elbow);
      elbow.add(at(cyl(0.1, 0.065, 0.24, M.shirt), 0, -0.12, 0)); // billow
      elbow.add(at(cyl(0.055, 0.055, 0.05, M.shirt), 0, -0.26, 0)); // cuff
      elbow.add(at(ball(0.05, M.skin, 8), 0, -0.31, 0));
      this.arms.push({ sh, elbow, sx });
    }
    this.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  }

  animate(dt, time, { heel = 0, turn = 0, speed = 0 } = {}) {
    const breathe = Math.sin(time * 1.6) * 0.015;
    this.torso.scale.y = 1 + breathe * 0.5;
    // balance against the deck's heel, lean into the wind at speed
    this.torso.rotation.z = THREE.MathUtils.lerp(this.torso.rotation.z, -heel * 0.6, Math.min(1, dt * 4));
    this.torso.rotation.x = THREE.MathUtils.lerp(this.torso.rotation.x, Math.min(0.15, speed * 0.012), Math.min(1, dt * 2));
    this.head.rotation.y = Math.sin(time * 0.35) * 0.25 + turn * 0.4;
    const wind = Math.sin(time * 4.3) * 0.15 + speed * 0.02;
    for (const l of this.locks) l.rotation.x = 0.12 + wind * 0.5;
    for (const t of this.bandTails) t.rotation.x = 0.3 + wind;
    this.sashTail.rotation.x = Math.sin(time * 2.1) * 0.08 - speed * 0.01;

    if (this.pose === 'walk') {
      this.torso.position.y = 0.98;
      this.walkPhase += dt * (3 + speed * 1.6);
      const s = Math.sin(this.walkPhase);
      this.legs.forEach(({ leg, knee }, i) => { const k = i ? s : -s; leg.rotation.x = k * 0.55; knee.rotation.x = Math.max(0, -k) * 0.7; });
      this.arms.forEach(({ sh, elbow }, i) => { sh.rotation.x = (i ? -s : s) * 0.5; sh.rotation.z = 0; elbow.rotation.x = -0.3; });
      this.hips.position.y = 0.95 + Math.abs(Math.cos(this.walkPhase)) * 0.04;
      return;
    }
    if (this.pose === 'sit' || this.pose === 'ride') {
      // seated: thighs forward, shins down, origin stays at seat level minus the thigh drop
      this.hips.position.y = 0.48;
      this.torso.position.y = 0.51;
      this.legs.forEach(({ leg, knee }, i) => { leg.rotation.set(-1.45, 0, (i ? 1 : -1) * 0.1); knee.rotation.x = 1.45; });
      if (this.pose === 'ride') { // arms up, cheering
        this.arms.forEach(({ sh, elbow, sx }, i) => {
          sh.rotation.x = -2.7 + Math.sin(time * 6 + i) * 0.15;
          sh.rotation.z = -sx * (0.35 + Math.sin(time * 5 + i * 2) * 0.1);
          elbow.rotation.x = -0.2;
        });
      } else {
        this.arms.forEach(({ sh, elbow, sx }) => { sh.rotation.set(-0.7, 0, -sx * 0.12); elbow.rotation.x = -0.6; });
      }
      return;
    }
    this.torso.position.y = 0.98;
    this.hips.position.y = 0.95;
    this.legs.forEach(({ leg, knee }, i) => { leg.rotation.x = 0; leg.rotation.z = (i ? 1 : -1) * 0.08; knee.rotation.x = 0; });
    if (this.pose === 'helm') {
      // both hands forward on the spokes, rocking with the steering
      this.arms.forEach(({ sh, elbow, sx }) => {
        sh.rotation.x = -1.05 + sx * turn * 0.25;
        sh.rotation.z = -sx * 0.18;
        elbow.rotation.x = -0.55;
      });
    } else {
      // idle: one hand on the belt, the other loose
      const [l, r] = this.arms;
      l.sh.rotation.set(0.1, 0, 0.35); l.elbow.rotation.x = -1.4;
      r.sh.rotation.set(Math.sin(time * 0.8) * 0.06, 0, -0.08); r.elbow.rotation.x = -0.15;
    }
  }
}
