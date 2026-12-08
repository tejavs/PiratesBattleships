import * as THREE from 'three';

/**
 * A warrior giant from primitives, modelled at human scale (about 1.85 m) and scaled up by
 * `height` / 1.85. Horned helmet, big beard, tunic with a fur cape, a weapon in the right hand
 * ('sword' or 'axe') and a round shield on the left forearm. Origin between the feet, facing +Z.
 *
 * Joints are posed every frame toward targets set by `pose()`:
 *   mode: 'idle' | 'guard' | 'walk' | 'sit'
 *   action (fight only): { type: 'attack' | 'block' | 'stagger', t: 0..1 }
 */
const lerpTo = (o, key, target, k) => { o[key] += (target - o[key]) * k; };

export class Giant extends THREE.Group {
  constructor({ name, height = 22, skin = 0xc68a62, tunic = 0x2f5fb0, trim = 0xd8b046, beard = 0xb0602a,
    helmet = 0x9aa3ad, horns = 0xf0e6cc, weapon = 'sword', shield = 0x2f5fb0, shieldBoss = 0xd8b046, girth = 1 }) {
    super();
    this.name = name;
    const m = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
    const M = {
      skin: m(skin, { roughness: 0.7 }), tunic: m(tunic), trim: m(trim, { metalness: 0.5, roughness: 0.4 }),
      beard: m(beard, { roughness: 1 }), helmet: m(helmet, { metalness: 0.7, roughness: 0.35 }), horns: m(horns, { roughness: 0.6 }),
      fur: m(0x6b4a30, { roughness: 1 }), leather: m(0x4a2c18), steel: m(0xc8ced6, { metalness: 0.85, roughness: 0.25 }),
      wood: m(0x6a4224), shield: m(shield), boss: m(shieldBoss, { metalness: 0.7, roughness: 0.3 }), dark: m(0x15100c),
    };
    const cyl = (r0, r1, h, mat, n = 12) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), mat);
    const ball = (r, mat, n = 14) => new THREE.Mesh(new THREE.SphereGeometry(r, n, Math.max(6, n - 4)), mat);
    const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

    const body = new THREE.Group();
    body.scale.setScalar(height / 1.85);
    this.add(body);
    this.body = body;

    // legs: fur boots, bare-ish legs wrapped in leather
    const hips = at(new THREE.Group(), 0, 0.95, 0);
    body.add(hips);
    this.hips = hips;
    this.legs = [];
    for (const sx of [-1, 1]) {
      const leg = at(new THREE.Group(), sx * 0.15 * girth, 0, 0);
      hips.add(leg);
      leg.add(at(cyl(0.15 * girth, 0.12 * Math.sqrt(girth), 0.5, M.tunic), 0, -0.25, 0));
      const knee = at(new THREE.Group(), 0, -0.48, 0);
      leg.add(knee);
      knee.add(at(cyl(0.1, 0.09, 0.3, M.leather), 0, -0.15, 0));
      knee.add(at(cyl(0.15, 0.13, 0.22, M.fur), 0, -0.36, 0.01));
      knee.add(at(box(0.2, 0.1, 0.34, M.fur), 0, -0.43, 0.07));
      this.legs.push({ leg, knee });
    }

    // torso: barrel chest tunic, belt, fur cape, pauldrons
    const torso = at(new THREE.Group(), 0, 0.96, 0);
    body.add(torso);
    this.torso = torso;
    torso.add(at(cyl(0.27, 0.23, 0.58, M.tunic, 16), 0, 0.3, 0));
    const chest = ball(0.27, M.tunic, 16); chest.scale.set(1.05, 0.55, 0.85); torso.add(at(chest, 0, 0.55, 0));
    torso.add(at(cyl(0.245, 0.245, 0.07, M.leather, 16), 0, 0.06, 0));
    torso.add(at(box(0.1, 0.08, 0.03, M.trim), 0, 0.06, 0.245));
    const cape = box(0.5, 0.62, 0.05, M.fur); cape.rotation.x = 0.08; torso.add(at(cape, 0, 0.32, -0.25));
    for (const sx of [-1, 1]) { const p = ball(0.13, M.fur, 10); p.scale.set(1.2, 0.8, 1.1); torso.add(at(p, sx * 0.3, 0.58, 0)); }
    const skirt = cyl(0.25, 0.3, 0.22, M.tunic, 16); torso.add(at(skirt, 0, -0.07, 0));
    if (girth !== 1) { // a heavier build: everything so far widens, and a round belly pushes out over the belt
      for (const o of torso.children) { o.scale.x *= girth; o.scale.z *= girth; o.position.x *= girth; o.position.z *= girth; }
      const belly = ball(0.27, M.tunic, 18); belly.scale.set(girth * 0.95, 0.85, girth * 0.9);
      torso.add(at(belly, 0, 0.2, 0.08 * girth));
      const belt = cyl(0.27 * girth, 0.27 * girth, 0.07, M.leather, 18); belt.scale.z = 0.98; torso.add(at(belt, 0, 0.06, 0.02 * girth));
      torso.add(at(box(0.12, 0.09, 0.03, M.trim), 0, 0.06, 0.29 * girth));
    }

    // head: helmet with horns, nose, big beard
    const head = at(new THREE.Group(), 0, 0.74, 0.02);
    torso.add(head);
    this.head = head;
    head.add(at(cyl(0.08, 0.09, 0.1, M.skin), 0, -0.05, 0));
    head.add(at(ball(0.15, M.skin), 0, 0.1, 0.01));
    head.add(at(ball(0.045, M.skin, 8), 0, 0.09, 0.155)); // nose
    for (const sx of [-1, 1]) head.add(at(ball(0.02, M.dark, 6), sx * 0.055, 0.13, 0.135));
    const beardM = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 12), M.beard);
    beardM.rotation.x = Math.PI; beardM.scale.set(1.1, 1, 0.75);
    head.add(at(beardM, 0, -0.1, 0.09));
    this.beard = beardM;
    for (const sx of [-1, 1]) { const mu = ball(0.06, M.beard, 8); mu.scale.set(1.4, 0.5, 0.7); head.add(at(mu, sx * 0.06, 0.05, 0.14)); }
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.helmet);
    head.add(at(helm, 0, 0.14, 0));
    head.add(at(cyl(0.168, 0.168, 0.04, M.trim, 16), 0, 0.15, 0));
    head.add(at(box(0.03, 0.12, 0.03, M.helmet), 0, 0.09, 0.16)); // nose guard
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.32, 10), M.horns);
      horn.position.set(sx * 0.18, 0.3, 0);
      horn.rotation.z = -sx * 0.75;
      head.add(horn);
    }

    // arms
    this.arms = [];
    for (const sx of [-1, 1]) {
      const sh = at(new THREE.Group(), sx * 0.33 * (1 + (girth - 1) * 0.75), 0.55, 0);
      torso.add(sh);
      const upper = cyl(0.085, 0.08, 0.3, M.skin); upper.scale.set(Math.sqrt(girth), 1, Math.sqrt(girth));
      sh.add(at(upper, 0, -0.15, 0));
      const elbow = at(new THREE.Group(), 0, -0.3, 0);
      sh.add(elbow);
      elbow.add(at(cyl(0.08, 0.07, 0.28, M.skin), 0, -0.14, 0));
      elbow.add(at(cyl(0.085, 0.085, 0.1, M.leather), 0, -0.2, 0)); // bracer
      const hand = at(new THREE.Group(), 0, -0.32, 0);
      elbow.add(hand);
      hand.add(ball(0.06, M.skin, 10));
      this.arms.push({ sh, elbow, hand, sx });
    }
    // facing +Z, the giant's right hand is on -X: arms[0] swings the weapon, arms[1] carries the shield
    this.weaponArm = this.arms[0];
    this.shieldArm = this.arms[1];

    // weapon in the right hand, held forward along the forearm's +Z
    const w = new THREE.Group();
    w.rotation.x = -Math.PI / 2; // blade (built down -Y) points forward out of the fist
    if (weapon === 'axe') {
      w.add(at(cyl(0.022, 0.022, 1.15, M.wood, 8), 0, -0.35, 0));
      const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 18, 1, false, -Math.PI / 2, Math.PI), M.steel);
      blade.rotation.z = Math.PI / 2;
      w.add(at(blade, 0.04, -0.85, 0));
      w.add(at(box(0.07, 0.12, 0.05, M.steel), 0, -0.85, 0));
    } else {
      w.add(at(cyl(0.025, 0.025, 0.2, M.leather, 8), 0, 0, 0)); // grip
      w.add(at(box(0.24, 0.035, 0.05, M.trim), 0, -0.11, 0));    // crossguard
      const blade = box(0.075, 1.05, 0.018, M.steel); w.add(at(blade, 0, -0.65, 0));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.053, 0.12, 4), M.steel); tip.rotation.z = Math.PI; tip.scale.z = 0.25; w.add(at(tip, 0, -1.23, 0));
    }
    this.weaponArm.hand.add(w);
    this.weapon = w;
    this.weaponTip = new THREE.Object3D(); this.weaponTip.position.set(0, -1.0, 0); w.add(this.weaponTip);

    // round shield strapped to the left forearm, facing outward
    const sh = new THREE.Group();
    const disc = cyl(0.3, 0.3, 0.04, M.shield, 24); disc.rotation.z = Math.PI / 2; sh.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 6, 24), M.trim); rim.rotation.y = Math.PI / 2; sh.add(rim);
    const boss = ball(0.07, M.boss, 10); boss.scale.x = 0.6; sh.add(at(boss, 0.03, 0, 0));
    sh.position.set(this.shieldArm.sx * 0.09, -0.14, 0);
    sh.rotation.y = this.shieldArm.sx > 0 ? 0 : Math.PI;
    this.shieldArm.elbow.add(sh);
    this.shield = sh;

    this.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.mode = 'idle';
    this.action = null;
    this.walkPhase = 0;
  }

  /** Pose every joint toward this frame's targets. */
  animate(dt, time) {
    const k = 1 - Math.exp(-dt * 10), kf = 1 - Math.exp(-dt * 26);
    const W = this.weaponArm, S = this.shieldArm, T = this.torso;
    const breathe = Math.sin(time * 1.3 + this.id) * 0.02;
    let tx = breathe, ty = 0, hipsY = 0.95, torsoY = 0.96;
    let w = { x: -0.25, z: -W.sx * 0.12, e: -0.35 }, s = { x: -0.2, z: -S.sx * 0.12, e: -0.4 };
    let legs = [{ x: 0, k: 0 }, { x: 0, k: 0 }];
    let fast = false;

    if (this.mode === 'walk') {
      this.walkPhase += dt * 3.2;
      const sn = Math.sin(this.walkPhase);
      legs = [{ x: sn * 0.5, k: Math.max(0, -sn) * 0.6 }, { x: -sn * 0.5, k: Math.max(0, sn) * 0.6 }];
      w = { x: -sn * 0.35 - 0.2, z: -W.sx * 0.12, e: -0.5 };
      s = { x: sn * 0.35 - 0.2, z: -S.sx * 0.12, e: -0.5 };
      hipsY = 0.95 + Math.abs(Math.cos(this.walkPhase)) * 0.03;
    } else if (this.mode === 'sit') {
      hipsY = 0.5; torsoY = 0.53; tx = 0.15;
      legs = [{ x: -1.45, k: 1.45 }, { x: -1.45, k: 1.45 }];
      w = { x: -0.7, z: -W.sx * 0.15, e: -0.7 }; s = { x: -0.8, z: -S.sx * 0.15, e: -0.6 };
    } else if (this.mode === 'guard' || this.mode === 'fight') {
      legs = [{ x: 0.25, k: 0.3 }, { x: -0.3, k: 0.15 }];
      hipsY = 0.9; tx = 0.1;
      w = { x: -1.0, z: -W.sx * 0.25, e: -1.1 };   // weapon up and ready
      s = { x: -1.1, z: -S.sx * 0.1, e: -1.2 };    // shield across the body
      const a = this.action;
      if (a) {
        const t = a.t;
        if (a.type === 'attack') {
          if (t < 0.42) { // wind up overhead
            const u = t / 0.42;
            w = { x: -1.0 - 1.9 * u, z: -W.sx * (0.25 + 0.2 * u), e: -1.1 + 0.6 * u };
            tx = 0.1 - 0.15 * u; ty = 0.35 * u;
          } else if (t < 0.6) { // the blow
            fast = true;
            w = { x: -0.55, z: -W.sx * 0.05, e: -0.1 };
            tx = 0.3; ty = -0.3;
            legs = [{ x: 0.55, k: 0.5 }, { x: -0.45, k: 0.1 }];
          } else { // recover
            const u = (t - 0.6) / 0.4;
            w = { x: -0.55 - 0.45 * u, z: -W.sx * (0.05 + 0.2 * u), e: -0.1 - 1.0 * u };
            tx = 0.3 - 0.2 * u; ty = -0.3 * (1 - u);
          }
        } else if (a.type === 'block') {
          const up = t > 0.15 && t < 0.8;
          if (up) { s = { x: -1.75, z: -S.sx * 0.35, e: -0.9 }; tx = -0.08; fast = true; }
        } else if (a.type === 'stagger') {
          const u = Math.sin(Math.min(1, t) * Math.PI);
          tx = -0.25 * u; s = { x: -1.6, z: -S.sx * 0.5, e: -0.6 };
          legs = [{ x: -0.3 * u, k: 0.4 * u }, { x: 0.35 * u, k: 0.2 }];
        }
      }
    } else { // idle
      w = { x: -0.15 + Math.sin(time * 0.7) * 0.03, z: -W.sx * 0.12, e: -0.4 };
    }

    const kk = fast ? kf : k;
    lerpTo(this.hips.position, 'y', hipsY, k);
    lerpTo(T.position, 'y', torsoY, k);
    lerpTo(T.rotation, 'x', tx, kk);
    lerpTo(T.rotation, 'y', ty, kk);
    lerpTo(W.sh.rotation, 'x', w.x, kk); lerpTo(W.sh.rotation, 'z', w.z, kk); lerpTo(W.elbow.rotation, 'x', w.e, kk);
    lerpTo(S.sh.rotation, 'x', s.x, kk); lerpTo(S.sh.rotation, 'z', s.z, kk); lerpTo(S.elbow.rotation, 'x', s.e, kk);
    this.legs.forEach(({ leg, knee }, i) => { lerpTo(leg.rotation, 'x', legs[i].x, k); lerpTo(knee.rotation, 'x', legs[i].k, k); });
    this.head.rotation.y = Math.sin(time * 0.4 + this.id) * (this.mode === 'idle' || this.mode === 'sit' ? 0.3 : 0.05);
    this.beard.rotation.z = Math.sin(time * 1.7 + this.id) * 0.04;
  }
}
