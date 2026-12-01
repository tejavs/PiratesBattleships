import * as THREE from 'three';

const RINGS = 40;
const RADIAL = 10;
const UP = new THREE.Vector3(0, 1, 0);
let mats = null;

function materials() {
  if (mats) return mats;
  const base = import.meta.env.BASE_URL + 'textures/viper/';
  const load = (file, setup) => {
    const t = new THREE.TextureLoader().load(base + file);
    t.colorSpace = THREE.SRGBColorSpace;
    setup?.(t);
    return t;
  };
  // skin: green scales with the cream belly plates on the underside (u = 0.75 around the tube)
  const skin = load('serpent_skin.webp', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 2);
    t.offset.x = -0.25;
  });
  const mane = load('mane_strip.webp', (t) => { t.wrapS = THREE.RepeatWrapping; });
  mats = {
    skin: new THREE.MeshStandardMaterial({ map: skin, roughness: 0.5 }),
    head: new THREE.MeshStandardMaterial({ color: 0x6a9e62, roughness: 0.5 }),
    headDark: new THREE.MeshStandardMaterial({ color: 0x3f6a3c, roughness: 0.55 }),
    belly: new THREE.MeshStandardMaterial({ color: 0xd6dc98, roughness: 0.6 }),
    mouth: new THREE.MeshStandardMaterial({ color: 0xb0202c, roughness: 0.45, side: THREE.DoubleSide }),
    mane: new THREE.MeshStandardMaterial({ map: mane, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 }),
    horn: new THREE.MeshStandardMaterial({ color: 0x6a1630, roughness: 0.6 }),
    eye: new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xffa000, emissiveIntensity: 1.6 }),
    pupil: new THREE.MeshBasicMaterial({ color: 0x120808 }),
    tooth: new THREE.MeshStandardMaterial({ color: 0xf6f1e0, roughness: 0.4 }),
    chain: new THREE.MeshStandardMaterial({ color: 0xc9a040, metalness: 0.8, roughness: 0.35 }),
  };
  return mats;
}

/** Crocodile-snouted dragon-serpent head (local +Z forward), maroon mane, jaw on a hinge. */
function buildHead(m) {
  const head = new THREE.Group();
  const blob = (mat, [sx, sy, sz], [x, y, z], parent = head) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), mat);
    b.scale.set(sx, sy, sz);
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  blob(m.head, [0.95, 0.78, 1.15], [0, 0.1, 0.1]);           // cranium
  blob(m.head, [0.6, 0.36, 1.35], [0, 0.06, 1.45]);          // long snout
  blob(m.mouth, [0.5, 0.1, 1.2], [0, -0.24, 1.4]);           // roof of the mouth
  for (const s of [1, -1]) {
    blob(m.headDark, [0.11, 0.09, 0.14], [s * 0.24, 0.33, 2.55]);             // nostrils
    const brow = blob(m.headDark, [0.34, 0.17, 0.55], [s * 0.5, 0.62, 0.8]);  // angry brow ridge
    brow.rotation.set(0.25, 0, -s * 0.35);
    blob(m.eye, [0.19, 0.17, 0.19], [s * 0.6, 0.45, 1.0]);
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.07), m.pupil);
    pupil.position.set(s * 0.77, 0.45, 1.05);
    head.add(pupil);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.2, 8), m.horn);
    horn.position.set(s * 0.42, 0.85, -0.45);
    horn.rotation.set(-2.0, 0, s * 0.35);
    head.add(horn);
    for (let k = 0; k < 6; k++) { // upper fangs along the snout
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.06, k === 1 ? 0.42 : 0.26, 5), m.tooth);
      t.position.set(s * (0.5 - k * 0.04), -0.26, 0.75 + k * 0.33);
      t.rotation.x = Math.PI;
      head.add(t);
    }
  }
  // mane: crests of maroon fronds sweeping back from the crown
  for (const [ry, rz, x] of [[0, 0, 0], [0.25, 0.45, 0.35], [-0.25, -0.45, -0.35]]) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), m.mane);
    card.position.set(x, 0.95, -0.85);
    card.rotation.set(0, Math.PI / 2 + ry, rz);
    card.rotateX(0.35);
    head.add(card);
  }
  // lower jaw on a hinge (opens wider while breathing fire)
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.25, 0.3);
  blob(m.head, [0.55, 0.2, 1.25], [0, -0.14, 1.05], jaw);
  blob(m.belly, [0.48, 0.12, 1.15], [0, -0.24, 1.0], jaw);   // pale throat
  blob(m.mouth, [0.46, 0.09, 1.1], [0, 0.02, 1.05], jaw);    // red mouth
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.0), m.mouth);
  tongue.position.set(0, 0.08, 1.45);
  jaw.add(tongue);
  for (const s of [1, -1]) {
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.4), m.mouth);
    fork.position.set(s * 0.07, 0.08, 2.05);
    fork.rotation.y = s * 0.35;
    jaw.add(fork);
    for (let k = 0; k < 5; k++) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 5), m.tooth);
      t.position.set(s * (0.42 - k * 0.04), 0.08, 0.7 + k * 0.33);
      jaw.add(t);
    }
  }
  head.add(jaw);
  return { head, jaw };
}

/**
 * A sea serpent standing upright beside the bow, harnessed to the ship. Lives in the ship's root
 * frame (+Z ahead), so it travels and turns with the ship; it sways, bobs and rides the waves.
 */
class Serpent extends THREE.Group {
  constructor(side, length = 22, radius = 1.55) {
    super();
    const m = materials();
    this.side = side;
    this.len = length;
    this.phase = side > 0 ? 0 : Math.PI * 0.7;
    this.centers = Array.from({ length: RINGS }, () => new THREE.Vector3());
    this.radii = Array.from({ length: RINGS }, (_, i) => {
      const s = i / (RINGS - 1); // 0 tail .. 1 head
      return radius * (0.2 + 0.8 * Math.sin(Math.PI * Math.min(1, s * 1.05)) ** 0.5) * (s > 0.92 ? 0.85 : 1);
    });

    const n = RINGS * (RADIAL + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
    const belly = new THREE.Color(1, 0.92, 0.55), back = new THREE.Color(1, 1, 1), c = new THREE.Color();
    for (let i = 0; i < RINGS; i++) {
      for (let j = 0; j <= RADIAL; j++) {
        const k = i * (RADIAL + 1) + j;
        uv[k * 2] = j / RADIAL;
        uv[k * 2 + 1] = i / (RINGS - 1);
        c.copy(belly).lerp(back, THREE.MathUtils.smoothstep(Math.sin((j / RADIAL) * Math.PI * 2), -0.6, 0.1));
        col.set([c.r, c.g, c.b], k * 3);
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const idx = [];
    for (let i = 0; i < RINGS - 1; i++) {
      for (let j = 0; j < RADIAL; j++) {
        const a = i * (RADIAL + 1) + j, b = a + RADIAL + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    g.setIndex(idx);
    this.body = new THREE.Mesh(g, m.skin);
    this.roar = 0; // 0..1 jaw wide open (fire breath)
    this.body.frustumCulled = false;
    this.add(this.body);

    // dragon-serpent head (like the figurehead): snout, brows, horns, mane, hinged jaw
    const { head, jaw } = buildHead(m);
    this.jaw = jaw;
    this.mouth = new THREE.Object3D(); // fire / hearts come out of here
    this.mouth.name = 'serpent_mouth';
    this.mouth.position.set(0, -0.1, 2.7);
    head.add(this.mouth);
    head.scale.setScalar(1.3);
    this.head = head;
    this.add(head);

    // mane running down the back of the neck (rebuilt every frame along the body)
    this.maneFrom = Math.floor(RINGS * 0.55);
    const mn = RINGS - this.maneFrom;
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mn * 2 * 3), 3));
    mg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(Array.from({ length: mn }, (_, i) => [i / 4, 0, i / 4, 1]).flat()), 2));
    const midx = [];
    for (let i = 0; i < mn - 1; i++) midx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    mg.setIndex(midx);
    mg.computeVertexNormals();
    this.mane = new THREE.Mesh(mg, m.mane);
    this.mane.frustumCulled = false;
    this.add(this.mane);

    // harness chain from the ship's bow to the neck
    this.chain = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1, 6, 1, true), m.chain);
    this.add(this.chain);
  }

  /**
   * swim: 0..1 how hard it is swimming (ship speed); anchor: bow point the chain starts at
   * (root-local); waveAt(x,z) world water height; toWorld(v) root-local -> world.
   */
  /**
   * Stands upright beside the bow (like the Perfume Viper's serpents): the body rises out of the
   * water, the neck arches forward and the head looks ahead and down. It sways and bobs, more
   * the faster the ship goes. start: column base (root-local x, z); top: column height above
   * the water; anchor: bow point the harness chain starts at; waveAt(x,z) world water height.
   */
  update(dt, time, swim, anchor, start, top, waveAt, toWorld) {
    this.phase += dt * (1.2 + 2.5 * swim);
    const w = toWorld(new THREE.Vector3(start.x, 0, start.z));
    const water = waveAt(w.x, w.z);
    this.water = this.water === undefined ? water : this.water + (water - this.water) * Math.min(1, dt * 4);
    const base = this.water - 4.5;
    const H = top + 4.5;                       // column length
    const R = 2.6;                             // neck arc radius
    const THETA = 1.95;                        // neck arc: up -> forward and a little down
    const COL = H / (H + R * THETA);           // share of the rings in the column
    const sway = (0.35 + 0.9 * swim) * this.side;
    const lean = 0.6 + 1.2 * swim;             // leans forward into the harness when pulling
    for (let i = 0; i < RINGS; i++) {
      const s = i / (RINGS - 1);
      const c = this.centers[i];
      const k = Math.min(s / COL, 1);          // 0 base .. 1 top of the column
      // column: straight up, gently S-curved, swaying sideways
      const wob = Math.sin(this.phase - k * 3.2);
      c.set(start.x + wob * sway * k * 0.8, base + k * H, start.z + lean * k * k + Math.sin(this.phase * 0.7 - k * 2) * 0.35 * k);
      if (s > COL) { // the arching neck
        const th = ((s - COL) / (1 - COL)) * THETA;
        const bob = 0.25 * Math.sin(this.phase * 1.1);
        c.y += R * Math.sin(th) + bob * th;
        c.z += R * (1 - Math.cos(th));
      }
    }
    const pos = this.body.geometry.attributes.position, nor = this.body.geometry.attributes.normal;
    const tan = new THREE.Vector3(), side = new THREE.Vector3(), nrm = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < RINGS; i++) {
      const c = this.centers[i];
      tan.subVectors(this.centers[Math.min(RINGS - 1, i + 1)], this.centers[Math.max(0, i - 1)]).normalize();
      side.set(-1, 0, 0).addScaledVector(tan, tan.x).normalize();
      nrm.crossVectors(side, tan).normalize();
      for (let j = 0; j <= RADIAL; j++) {
        const a = (j / RADIAL) * Math.PI * 2;
        d.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(nrm, Math.sin(a));
        const k = i * (RADIAL + 1) + j;
        nor.setXYZ(k, d.x, d.y, d.z);
        pos.setXYZ(k, c.x + d.x * this.radii[i], c.y + d.y * this.radii[i], c.z + d.z * this.radii[i]);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
    // mane: a crest standing up from the back of the neck, sweeping back, taller toward the head
    const mp = this.mane.geometry.attributes.position;
    for (let i = this.maneFrom; i < RINGS; i++) {
      const c = this.centers[i];
      tan.subVectors(this.centers[Math.min(RINGS - 1, i + 1)], this.centers[Math.max(0, i - 1)]).normalize();
      side.set(-1, 0, 0).addScaledVector(tan, tan.x).normalize();
      nrm.crossVectors(side, tan).normalize();
      const k = (i - this.maneFrom) / (RINGS - 1 - this.maneFrom);
      const r = this.radii[i] * 0.75, h = 0.7 + 1.3 * k;
      const j = (i - this.maneFrom) * 2;
      mp.setXYZ(j, c.x + nrm.x * r, c.y + nrm.y * r, c.z + nrm.z * r);
      mp.setXYZ(j + 1, c.x + nrm.x * (r + h) - tan.x * h * 0.5, c.y + nrm.y * (r + h) - tan.y * h * 0.5, c.z + nrm.z * (r + h) - tan.z * h * 0.5);
    }
    mp.needsUpdate = true;
    this.mane.geometry.computeVertexNormals();
    this.jaw.rotation.x = 0.06 + 0.6 * this.roar + 0.05 * Math.sin(this.phase * 1.3);
    this.roar = Math.max(0, this.roar - dt * 2);
    const tip = this.centers[RINGS - 1];
    tan.subVectors(tip, this.centers[RINGS - 3]).normalize();
    this.head.position.copy(tip);
    // aim along the body in the ship's local frame (Object3D.lookAt would take world coordinates)
    this.head.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(tip.clone().add(tan), tip, nrm));
    // chain: bow anchor -> neck
    const neck = this.centers[Math.floor(RINGS * 0.42)];
    const len = anchor.distanceTo(neck);
    this.chain.position.copy(anchor).lerp(neck, 0.5);
    this.chain.scale.set(1, len, 1);
    this.chain.quaternion.setFromUnitVectors(UP, d.subVectors(neck, anchor).normalize());
  }
}

/** Two serpents harnessed to the bow of `ship` (a PirateShip). */
export class SerpentTeam extends THREE.Group {
  constructor(ship) {
    super();
    this.name = 'serpents';
    this.ship = ship;
    this.snakes = [new Serpent(1), new Serpent(-1)];
    this.add(...this.snakes);
    this.lastPos = null;
    this.speed = 0;
  }

  /** The serpents' mouths (fire breath origins). */
  get mouths() {
    return this.snakes.map((s) => s.mouth);
  }

  update(dt, time, waves) {
    const ship = this.ship;
    // speed from how far the ship moved (works for remote ships too)
    if (this.lastPos && dt > 0) {
      const v = ship.position.distanceTo(this.lastPos) / dt;
      this.speed += (Math.min(v, 20) - this.speed) * Math.min(1, dt * 3);
    }
    this.lastPos = ship.position.clone();
    const swim = THREE.MathUtils.clamp(this.speed / 9, 0, 1);
    const L = ship.hull.halfLength;
    ship.updateMatrixWorld();
    const toWorld = (v) => ship.localToWorld(v);
    const waveAt = (x, z) => waves.getHeight(x, z, time);
    const hull = ship.hull;
    const sb = 0.86;                                     // station beside the bow
    const gw = hull.gunwale?.(sb) ?? hull.height * 0.2;
    const top = gw + 5;                                  // heads tower over the bow
    for (const s of this.snakes) {
      const start = new THREE.Vector3(s.side * (hull.halfWidth(sb, 1) + 1.9), 0, L * sb);
      const anchor = new THREE.Vector3(s.side * (hull.halfWidth(0.9, gw) - 0.2), ship.body.position.y + gw, L * 0.9);
      s.update(dt, time, swim, anchor, start, top, waveAt, toWorld);
    }
  }
}
