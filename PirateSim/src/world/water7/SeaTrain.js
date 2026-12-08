import * as THREE from 'three';

/**
 * The sea train: a steam locomotive with paddle wheels and three coaches running a closed loop
 * of track on pillars over the sea. It waits at the station, runs one lap and comes back.
 * The last coach is an open observation car: board it at the station (a park-style ride).
 *
 *   const train = new SeaTrain(points, { railY, stationMarker })   // points: local Vector3s, closed loop
 *   train.group, train.update(dt, time), train.ride, train.pillars [{x, z}]
 * The first point is where the locomotive's nose stops at the station.
 */
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r0, r1, h, m, n = 16) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

const WAIT = 16;          // s at the station
const VMAX = 18, ACC = 1.3; // m/s, m/s²
const CARS = [{ len: 11, gap: 1.2 }, { len: 9, gap: 1.2 }, { len: 9, gap: 1.2 }, { len: 9, gap: 0 }];

function windowTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#2f5fa8'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#f2e8cc'; g.fillRect(0, 8, 256, 34);
  g.fillStyle = '#d8b046'; g.fillRect(0, 44, 256, 4);
  for (let i = 0; i < 6; i++) { g.fillStyle = '#20303c'; g.fillRect(12 + i * 41, 14, 28, 22); g.fillStyle = '#7fb0d0'; g.fillRect(14 + i * 41, 16, 24, 9); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function locomotive(M) {
  const g = new THREE.Group(); // nose towards +Z, length 11, origin at the middle of the wheelbase, rail top y = 0
  g.add(at(box(2.4, 0.6, 10.5, M.iron), 0, 0.7, 0));                     // frame
  const boiler = cyl(1.15, 1.15, 6.2, M.green, 20); boiler.rotation.x = Math.PI / 2; g.add(at(boiler, 0, 2.15, 1.6));
  for (const z of [-0.6, 1.6, 3.8]) { const band = cyl(1.19, 1.19, 0.18, M.brass, 20); band.rotation.x = Math.PI / 2; g.add(at(band, 0, 2.15, z)); }
  const smokebox = cyl(1.2, 1.2, 0.9, M.iron, 20); smokebox.rotation.x = Math.PI / 2; g.add(at(smokebox, 0, 2.15, 5.0));
  const face = cyl(0.95, 0.95, 0.12, M.red, 20); face.rotation.x = Math.PI / 2; g.add(at(face, 0, 2.15, 5.48));
  g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), M.lamp), 0, 3.25, 5.4)); // headlamp
  const stack = cyl(0.55, 0.32, 1.6, M.iron, 14); g.add(at(stack, 0, 3.9, 4.5));
  g.add(at(cyl(0.62, 0.62, 0.25, M.brass, 14), 0, 4.75, 4.5));
  g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.brass), 0, 3.2, 2.2)); // dome
  g.add(at(box(2.7, 3.0, 3.0, M.red), 0, 2.4, -3.4));                     // cab
  g.add(at(box(3.0, 0.25, 3.5, M.iron), 0, 4.0, -3.4));
  for (const sx of [-1, 1]) g.add(at(box(0.05, 1.0, 1.2, M.glass), sx * 1.36, 2.9, -3.4));
  const catcher = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.6, 4), M.red); catcher.rotation.set(Math.PI / 2, Math.PI / 4, 0); catcher.scale.set(1, 1, 0.5);
  g.add(at(catcher, 0, 0.8, 6.0));
  // paddle wheels in half-round boxes on each side: the sea train's trademark
  const wheels = [];
  for (const sx of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(sx * 1.7, 1.4, 0.2); g.add(w);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.1, 6, 24), M.red); rim.rotation.y = Math.PI / 2; w.add(rim);
    for (let i = 0; i < 8; i++) { const p = box(0.35, 2.8, 0.2, M.wood); p.rotation.x = (i / 8) * Math.PI; w.add(p); }
    wheels.push(w);
    const cover = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.55, 20, 1, false, 0, Math.PI), M.green);
    cover.rotation.z = Math.PI / 2; g.add(at(cover, sx * 1.75, 1.45, 0.2));
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { g, wheels, chimney: new THREE.Vector3(0, 5, 4.5) };
}

function coach(M, open = false) {
  const g = new THREE.Group(); // length 9, nose +Z
  g.add(at(box(2.5, 0.5, 8.8, M.iron), 0, 0.65, 0));
  for (const z of [-3, 3]) for (const sx of [-1, 1]) { const w = cyl(0.45, 0.45, 0.25, M.iron, 12); w.rotation.z = Math.PI / 2; g.add(at(w, sx * 1.05, 0.45, z)); }
  if (!open) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.6, 8.6), [M.side, M.side, M.cream, M.cream, M.cream, M.cream]);
    g.add(at(body, 0, 2.2, 0));
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 8.8, 16, 1, false, -Math.PI / 2, Math.PI), M.red);
    roof.material = M.red;
    roof.rotation.x = -Math.PI / 2; roof.scale.set(1, 1, 0.35); g.add(at(roof, 0, 3.5, 0)); // arches across the coach
  } else {
    // observation car: low sides, benches, a striped awning on posts
    g.add(at(box(2.7, 0.35, 8.6, M.cream), 0, 1.07, 0));
    for (const sx of [-1, 1]) g.add(at(box(0.12, 0.9, 8.6, M.side), sx * 1.3, 1.6, 0));
    g.add(at(box(2.7, 0.9, 0.12, M.side), 0, 1.6, -4.25));
    for (const z of [-2.6, 0, 2.6]) { g.add(at(box(2.1, 0.25, 0.7, M.red), 0, 1.6, z)); g.add(at(box(2.1, 0.7, 0.12, M.red), 0, 1.95, z - 0.38)); }
    for (const sx of [-1, 1]) for (const z of [-4.1, 4.1]) g.add(at(cyl(0.06, 0.06, 2.2, M.brass, 6), sx * 1.25, 2.6, z));
    g.add(at(box(2.8, 0.12, 8.6, M.awning), 0, 3.7, 0));
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export class SeaTrain {
  constructor(points, { railY = 4.2, stationMarker, onSmoke } = {}) {
    this.group = new THREE.Group();
    this.curve = new THREE.CatmullRomCurve3(points, true, 'centripetal');
    this.L = this.curve.getLength();
    this.railY = railY;
    this.onSmoke = onSmoke;
    const M = {
      iron: mat(0x2a2c30, { metalness: 0.5, roughness: 0.5 }), green: mat(0x1f5a44, { metalness: 0.3, roughness: 0.45 }),
      red: mat(0x9a2a24), brass: mat(0xd0a640, { metalness: 0.8, roughness: 0.3 }), wood: mat(0x6a4224),
      cream: mat(0xf2e8cc), glass: mat(0x88b8d8, { roughness: 0.2 }), lamp: new THREE.MeshBasicMaterial({ color: 0xfff0b0 }),
      side: mat(0xffffff, { map: windowTexture() }), stone: mat(0x9a948a, { roughness: 0.95 }),
      awning: mat(0xffffff, { map: (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const g = c.getContext('2d'); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f2f0e8' : '#2f5fa8'; g.fillRect(i * 8, 0, 8, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() }),
    };
    this.#track(M);
    const loco = locomotive(M);
    this.wheels = loco.wheels;
    this.chimney = loco.chimney;
    this.cars = [loco.g, coach(M), coach(M), coach(M, true)];
    for (const c of this.cars) this.group.add(c);
    // the rider's seat: middle bench of the observation car
    this.seat = new THREE.Object3D(); this.seat.position.set(0, 1.73, 0.35); this.cars[3].add(this.seat);

    this.s = 0; this.v = 0; this.state = 'wait'; this.t = 0; this.lap = 0;
    this.#place();
    const train = this;
    this.ride = {
      name: 'Tide Train', marker: stationMarker, pose: 'sit', boardedLap: -1,
      ready() { return train.state === 'wait' && train.t < WAIT - 2; },
      board() { this.boardedLap = train.lap; return { seat: train.seat, offset: new THREE.Vector3() }; },
      finished() { return train.lap > this.boardedLap && train.state === 'wait'; },
      end() {},
    };
  }

  #track(M) {
    const N = Math.ceil(this.L / 2);
    const sleeper = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 0.3, 0.6), M.wood, N);
    const bed = new THREE.InstancedMesh(new THREE.BoxGeometry(4.2, 0.8, 2.1), M.stone, N);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3();
    const railPts = [[], []];
    for (let i = 0; i < N; i++) {
      const u = i / N;
      this.curve.getPointAt(u, p); this.curve.getTangentAt(u, tan); tan.y = 0; tan.normalize();
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
      sleeper.setMatrixAt(i, m.compose(p.clone().setY(this.railY - 0.25), q, s));
      bed.setMatrixAt(i, m.compose(p.clone().setY(this.railY - 0.85), q, s));
      side.crossVectors(up, tan).normalize();
      railPts[0].push(p.clone().addScaledVector(side, 0.75).setY(this.railY - 0.05));
      railPts[1].push(p.clone().addScaledVector(side, -0.75).setY(this.railY - 0.05));
    }
    this.group.add(sleeper, bed);
    for (const pts of railPts) {
      const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), N, 0.09, 4, true), M.iron);
      this.group.add(rail);
    }
    // pillars every ~26 m (the island skips the ones standing on its quay)
    this.pillars = [];
    const np = Math.floor(this.L / 26);
    for (let i = 0; i < np; i++) {
      this.curve.getPointAt(i / np, p);
      this.pillars.push({ x: p.x, z: p.z });
    }
  }

  /** Build the pillar meshes the island keeps (over water only). */
  addPillars(list) {
    const M = new THREE.MeshStandardMaterial({ color: 0x8f887c, roughness: 0.95 });
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.1, 1.5, 1, 10).translate(0, 0.5, 0), M, list.length);
    const m = new THREE.Matrix4();
    list.forEach((p, i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, -10, p.z), new THREE.Quaternion(), new THREE.Vector3(1, this.railY - 1.2 + 10, 1))));
    this.group.add(im);
  }

  #place() {
    let back = 0;
    const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    this.cars.forEach((car, i) => {
      const len = CARS[i].len;
      const front = this.s - back, rear = front - len;
      const wrap = (x) => (((x % this.L) + this.L) % this.L) / this.L;
      this.curve.getPointAt(wrap(front - 0.8), a);
      this.curve.getPointAt(wrap(rear + 0.8), b);
      p.addVectors(a, b).multiplyScalar(0.5);
      car.position.set(p.x, this.railY, p.z);
      car.rotation.y = Math.atan2(a.x - b.x, a.z - b.z);
      back += len + CARS[i].gap;
    });
  }

  update(dt, time) {
    if (this.state === 'wait') {
      this.t += dt;
      if (this.t >= WAIT) { this.state = 'run'; this.t = 0; this.v = 0; this.run = 0; }
    } else {
      const left = this.L - this.run;
      this.v = Math.min(VMAX, this.v + ACC * dt, Math.sqrt(Math.max(0, 2 * ACC * left)) + 0.3);
      const step = Math.min(left, this.v * dt);
      this.run += step;
      this.s = (this.s + step) % this.L;
      if (this.L - this.run < 0.05) { this.state = 'wait'; this.t = 0; this.v = 0; this.s = 0; this.lap++; }
    }
    this.#place();
    for (const w of this.wheels) w.rotation.x -= (this.v / 1.45) * dt;
    if (this.v > 1 && this.onSmoke) {
      this.smokeAcc = (this.smokeAcc ?? 0) + dt * (0.6 + this.v / 6);
      while (this.smokeAcc > 0.12) { this.smokeAcc -= 0.12; this.onSmoke(this.cars[0].localToWorld(this.chimney.clone()), this.v); }
    }
  }
}
