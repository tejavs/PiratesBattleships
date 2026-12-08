import * as THREE from 'three';

/**
 * A Yagara bull: a plump seahorse-like water beast that swims the canals with a little two-seat
 * boat strapped to its back. Origin at the waterline under the body, facing +Z, about 6 m long.
 * userData: seat (where the rider sits), pose 'sit', seatDrop, water (it swims, never walks),
 * prompt texts, reach, animate(dt, time, speed).
 */
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
let M = null;
function mats() {
  return (M ??= {
    hide: mat(0x4a9fb8), belly: mat(0xd8eef0), fin: mat(0x2f7088), eye: mat(0xffffff, { roughness: 0.3 }),
    pupil: mat(0x111111), mouth: mat(0x7a3040), wood: mat(0x8a5a30), woodDark: mat(0x5a3a1e), cushion: mat(0xc0303a),
    brass: mat(0xd0a640, { metalness: 0.7, roughness: 0.3 }), canopy: mat(0xf2e6c8, { side: THREE.DoubleSide }),
  });
}

const ball = (r, m, n = 16) => new THREE.Mesh(new THREE.SphereGeometry(r, n, Math.max(8, n - 4)), m);
const cyl = (r0, r1, h, m, n = 12) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), m);
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

export function yagaraBull({ hide } = {}) {
  const K = mats();
  const skin = hide ? mat(hide) : K.hide;
  const g = new THREE.Group();
  g.name = 'yagara-bull';
  g.rotation.order = 'YXZ'; // yaw, then pitch up the water ramps
  const body = new THREE.Group();
  g.add(body);

  // plump body riding low in the water, pale belly
  const torso = ball(1.25, skin, 20); torso.scale.set(1, 0.85, 1.7); body.add(at(torso, 0, 0.55, 0));
  const belly = ball(1.15, K.belly, 18); belly.scale.set(0.9, 0.6, 1.55); body.add(at(belly, 0, 0.25, 0.1));
  // neck rising at the front, head with a long tube snout pointing forward
  const neck = cyl(0.55, 0.75, 1.9, skin, 14); neck.rotation.x = 0.45; body.add(at(neck, 0, 1.55, 1.75));
  const head = new THREE.Group(); body.add(at(head, 0, 2.55, 2.25));
  const skull = ball(0.62, skin, 16); skull.scale.set(0.9, 0.9, 1.05); head.add(skull);
  const snout = cyl(0.2, 0.28, 1.2, skin, 10); snout.rotation.x = Math.PI / 2; head.add(at(snout, 0, -0.12, 0.95));
  const mouth = cyl(0.22, 0.22, 0.08, K.mouth, 10); mouth.rotation.x = Math.PI / 2; head.add(at(mouth, 0, -0.12, 1.55));
  for (const sx of [-1, 1]) {
    const eye = ball(0.24, K.eye, 12); head.add(at(eye, sx * 0.4, 0.2, 0.3));
    head.add(at(ball(0.12, K.pupil, 8), sx * 0.52, 0.22, 0.42));
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), K.fin);
    ear.rotation.z = -sx * 0.8; head.add(at(ear, sx * 0.45, 0.55, -0.1));
  }
  // a crest of fins down the neck and back
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6 - i * 0.05, 5), K.fin);
    f.rotation.x = -0.5; body.add(at(f, 0, 3.0 - i * 0.38, 2.0 - i * 0.42));
  }
  // flippers and a curled tail
  const flippers = [];
  for (const sx of [-1, 1]) {
    const fl = ball(0.4, K.fin, 10); fl.scale.set(0.3, 0.25, 1); fl.position.set(sx * 1.15, 0.25, 0.9); fl.rotation.y = sx * 0.4;
    body.add(fl); flippers.push(fl);
  }
  const tail = new THREE.Group(); body.add(at(tail, 0, 0.45, -1.9));
  const curl = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.22, 8, 16, Math.PI * 1.5), skin);
  curl.rotation.y = Math.PI / 2; tail.add(at(curl, 0, 0.5, -0.5));

  // the boat strapped on its back: a little wooden shell, a red cushioned bench, a canopy
  const boat = new THREE.Group(); body.add(at(boat, 0, 1.35, -0.35));
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(0.05 + Math.sin(t * Math.PI / 2) * 1.05, t * 0.75)); }
  const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), K.wood); shell.scale.set(1, 1, 1.6); boat.add(shell);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.08, 6, 24), K.brass); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1.6, 1);
  boat.add(at(rim, 0, 0.76, 0));
  boat.add(at(box(1.6, 0.18, 0.7, K.cushion), 0, 0.42, -0.25)); // bench
  boat.add(at(box(1.6, 0.6, 0.12, K.cushion), 0, 0.75, -0.62)); // backrest
  for (const sx of [-1, 1]) for (const sz of [-0.9, 0.6]) boat.add(at(cyl(0.035, 0.035, 1.6, K.brass, 6), sx * 0.85, 1.5, sz));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.9, 14, 1, true, -Math.PI / 2, Math.PI), K.canopy);
  roof.rotation.x = Math.PI / 2; roof.scale.set(0.85, 1, 0.3); boat.add(at(roof, 0, 2.3, -0.15));
  // reins from the bench to the bull's head
  for (const sx of [-1, 1]) {
    const from = new THREE.Vector3(sx * 0.3, 2.1, -0.1), to = new THREE.Vector3(sx * 0.35, 2.45, 2.3);
    const rein = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, 0.025, 4), K.woodDark);
    body.add(rein);
  }

  const seat = new THREE.Vector3(0, 1.35 + 0.51, -0.6); // bench top, in the bull's own frame
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  Object.assign(g.userData, {
    seat, pose: 'sit', seatDrop: 0.48, water: true, reach: 5.5,
    prompt: '🐎 E: ride the seahorse', ridePrompt: '🐎 E: hop off at a quay · Shift: faster',
    animate(dt, time, speed) {
      const k = 2 + speed * 0.5;
      tail.rotation.y = Math.sin(time * k) * 0.35;
      flippers.forEach((f, i) => { f.rotation.x = Math.sin(time * k * 1.3 + i * Math.PI) * 0.5; });
      head.rotation.x = Math.sin(time * 1.1) * 0.06;
      body.position.y = Math.sin(time * 1.7) * 0.06;
    },
  });
  return g;
}
